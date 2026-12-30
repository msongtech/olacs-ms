const INVENTORY_TABS = [
  { key:'dashboard', label:'Dashboard' },
  { key:'items', label:'Inventory Register' },
  { key:'warehouses', label:'Warehouses' },
  { key:'stock', label:'Stock Levels' },
  { key:'movements', label:'Inventory Journals' },
  { key:'batches', label:'Batches & Expiry' },
  { key:'valuation', label:'Valuation' },
  { key:'reports', label:'Reports' }
];
const INVENTORY_CATEGORIES = ['Textbooks','Stationery','Uniforms','Food Stores','Cleaning Supplies','Medical Supplies','ICT Consumables','Maintenance Spares','Other'];
const INVENTORY_UNITS = ['Each','Box','Pack','Kg','Litre','Ream','Pair','Set'];
const INVENTORY_COSTING = ['FIFO','LIFO','Average Cost'];
const INVENTORY_MOVEMENT_TYPES = ['Receipt','Issue','Transfer','Adjustment'];

function invId(prefix){ return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,7); }
function invToday(){ return new Date().toISOString().slice(0,10); }
function invMoney(n){ return 'ZMW ' + (Number(n)||0).toLocaleString('en-ZM', {minimumFractionDigits:2, maximumFractionDigits:2}); }
function invNum(v){ return Math.max(0, Number(v)||0); }
function invEsc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

async function invEnsureData(){
  let items = await DB.get('inventory:items', null);
  if(!items){
    items = [];
    await DB.set('inventory:items', items);
  }
  let warehouses = await DB.get('inventory:warehouses', null);
  if(!warehouses){
    warehouses = [{ id:'wh_main', name:'Main Store', location:'Administration', manager:'Store Manager', active:true }];
    await DB.set('inventory:warehouses', warehouses);
  }
  let movements = await DB.get('inventory:movements', null);
  if(!movements){
    movements = [];
    await DB.set('inventory:movements', movements);
  }
  return { items, warehouses, movements };
}

function invItemName(data, itemId){
  const item = data.items.find(i=>i.id===itemId);
  return item ? `${item.sku} - ${item.name}` : '';
}
function invWarehouseName(data, warehouseId){
  const wh = data.warehouses.find(w=>w.id===warehouseId);
  return wh ? wh.name : '';
}
function invSignedMovements(data, itemId, warehouseId){
  const rows = [];
  data.movements.filter(m=>!itemId || m.itemId===itemId).forEach(m=>{
    const qty = Number(m.qty)||0;
    const unitCost = Number(m.unitCost)||0;
    if(m.type === 'Receipt'){
      if(!warehouseId || warehouseId===m.warehouseId) rows.push(Object.assign({}, m, { signedQty:qty, signedValue:qty*unitCost, warehouseId:m.warehouseId }));
    } else if(m.type === 'Issue'){
      if(!warehouseId || warehouseId===m.warehouseId) rows.push(Object.assign({}, m, { signedQty:-qty, signedValue:-qty*unitCost, warehouseId:m.warehouseId }));
    } else if(m.type === 'Transfer'){
      if(!warehouseId || warehouseId===m.warehouseId) rows.push(Object.assign({}, m, { signedQty:-qty, signedValue:-qty*unitCost, warehouseId:m.warehouseId }));
      if(m.targetWarehouseId && (!warehouseId || warehouseId===m.targetWarehouseId)) rows.push(Object.assign({}, m, { signedQty:qty, signedValue:qty*unitCost, warehouseId:m.targetWarehouseId }));
    } else if(m.type === 'Adjustment'){
      const direction = m.adjustmentDirection === 'Decrease' ? -1 : 1;
      if(!warehouseId || warehouseId===m.warehouseId) rows.push(Object.assign({}, m, { signedQty:direction*qty, signedValue:direction*qty*unitCost, warehouseId:m.warehouseId }));
    }
  });
  return rows.sort((a,b)=> (a.date||'').localeCompare(b.date||'') || (a.createdAt||0)-(b.createdAt||0));
}
function invStockQty(data, itemId, warehouseId){
  return invSignedMovements(data, itemId, warehouseId).reduce((a,m)=>a+(Number(m.signedQty)||0),0);
}
function invAverageUnitCost(data, itemId){
  const receipts = data.movements.filter(m=>m.itemId===itemId && ['Receipt','Adjustment'].includes(m.type) && (m.adjustmentDirection!=='Decrease'));
  const qty = receipts.reduce((a,m)=>a+(Number(m.qty)||0),0);
  const val = receipts.reduce((a,m)=>a+(Number(m.qty)||0)*(Number(m.unitCost)||0),0);
  return qty ? val / qty : 0;
}
function invValueByMethod(data, item){
  const qtyOnHand = invStockQty(data, item.id);
  if(qtyOnHand <= 0) return 0;
  if(item.costingMethod === 'Average Cost') return qtyOnHand * invAverageUnitCost(data, item.id);
  const layers = [];
  invSignedMovements(data, item.id).forEach(m=>{
    const qty = Number(m.signedQty)||0;
    const cost = Number(m.unitCost)||0;
    if(qty > 0){
      layers.push({ qty, cost });
    } else if(qty < 0){
      let needed = Math.abs(qty);
      while(needed > 0 && layers.length){
        const idx = item.costingMethod === 'LIFO' ? layers.length-1 : 0;
        const take = Math.min(needed, layers[idx].qty);
        layers[idx].qty -= take;
        needed -= take;
        if(layers[idx].qty <= 0.00001) layers.splice(idx,1);
      }
    }
  });
  return layers.reduce((a,l)=>a+l.qty*l.cost,0);
}
function invLowStockItems(data){
  return data.items.filter(i=> invStockQty(data, i.id) <= (Number(i.reorderLevel)||0));
}
function invExpiryRows(data){
  const today = new Date(invToday() + 'T00:00:00');
  return data.movements.filter(m=>m.batchNo || m.expiryDate).map(m=>{
    const exp = m.expiryDate ? new Date(m.expiryDate + 'T00:00:00') : null;
    const days = exp && !isNaN(exp.getTime()) ? Math.floor((exp - today)/86400000) : null;
    return Object.assign({}, m, { daysToExpiry:days });
  }).sort((a,b)=> (a.daysToExpiry ?? 999999) - (b.daysToExpiry ?? 999999));
}
function invReportRows(data){
  return data.items.map(i=>[
    i.sku, i.name, i.category, i.unit, i.costingMethod,
    invStockQty(data, i.id), Number(i.reorderLevel)||0,
    invMoney(invAverageUnitCost(data, i.id)), invMoney(invValueByMethod(data, i)), i.barcode
  ]);
}
function invReportHtml(data){
  const headers = ['SKU','Item','Category','Unit','Costing','Qty','Reorder','Avg Cost','Value','Barcode'];
  const rows = invReportRows(data);
  return `<h1>Inventory Stock Report</h1><div class="meta">${SETTINGS.schoolName} - ${fmtDate(invToday())}</div>
    <table><thead><tr>${headers.map((h,i)=>`<th class="${i===1||i===2?'left':''}">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r=>`<tr>${r.map((c,i)=>`<td class="${i===1||i===2?'left':''}">${invEsc(c)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${headers.length}">No inventory items.</td></tr>`}</tbody></table>`;
}
function invPrint(data){ Export.printSection(invReportHtml(data), 'Inventory Stock Report', 'landscape'); }
function invExportExcel(data){ Export.toExcel(['SKU','Item','Category','Unit','Costing','Qty','Reorder','Avg Cost','Value','Barcode'], invReportRows(data), 'inventory_stock_report.xlsx', 'Inventory'); }
function invExportPdf(data){ Export.toPDF('Inventory Stock Report', ['SKU','Item','Category','Unit','Costing','Qty','Reorder','Avg Cost','Value','Barcode'], invReportRows(data), 'inventory_stock_report.pdf'); }

async function renderInventory(){
  const main = document.getElementById('mainArea');
  main.innerHTML = `<div style="text-align:center;padding:40px;color:var(--ink-soft);">Loading inventory controls&hellip;</div>`;
  const data = await invEnsureData();
  App.inventoryTab = App.inventoryTab || 'dashboard';
  main.innerHTML = `
    <div class="page-head inventory-head">
      <div><h1>Inventory ERP</h1><div class="meta">Phase 4 stock control, valuation, batches, and warehouses &middot; ${currentTermName()}</div></div>
      <div class="head-actions">
        <button class="btn line sm" id="invPrintBtn">Print</button>
        <button class="btn line sm" id="invReportsBtn">Reports</button>
        <button class="btn line sm" id="invExportBtn">Export</button>
        <button class="btn sm" id="invNewItemBtn">New Item</button>
      </div>
    </div>
    <div class="inventory-tabs">
      ${INVENTORY_TABS.map(t=>`<button class="inventory-tab ${App.inventoryTab===t.key?'active':''}" data-inventory-tab="${t.key}">${t.label}</button>`).join('')}
    </div>
    <div id="inventoryBody"></div>
  `;
  document.querySelectorAll('[data-inventory-tab]').forEach(btn=> btn.onclick = async ()=>{
    App.inventoryTab = btn.dataset.inventoryTab;
    await renderInventory();
  });
  document.getElementById('invPrintBtn').onclick = ()=> invPrint(data);
  document.getElementById('invReportsBtn').onclick = async ()=>{ App.inventoryTab = 'reports'; await renderInventory(); };
  document.getElementById('invExportBtn').onclick = ()=> invExportExcel(data);
  document.getElementById('invNewItemBtn').onclick = ()=> invOpenItemModal(data);
  await invImportProcurementReceipts(data);
  invRenderTab(data);
}

async function invImportProcurementReceipts(data){
  const grns = await DB.get('procurement:goodsReceipts', []);
  if(!Array.isArray(grns) || !grns.length) return;
  const movements = await DB.get('inventory:movements', []);
  const imported = new Set(movements.map(m=>m.procurementGrnId).filter(Boolean));
  const newReceipts = grns.filter(g=>g && g.id && !imported.has(g.id));
  if(!newReceipts.length) return;
  let items = await DB.get('inventory:items', []);
  const mainWh = (data.warehouses[0] && data.warehouses[0].id) || 'wh_main';
  newReceipts.forEach(g=>{
    const itemName = `Procurement Receipt ${g.ref || ''}`.trim();
    const seq = String(items.length + 1).padStart(4,'0');
    const sku = 'INV-' + seq;
    const item = { id:invId('item'), sku, name:itemName, category:'Other', unit:'Each', costingMethod:'Average Cost', reorderLevel:0, standardCost:Number(g.total)||0, barcode:'BC-' + sku + '-' + Date.now().toString().slice(-5), active:true, createdAt:Date.now(), source:'Procurement' };
    items.push(item);
    movements.unshift({ id:invId('mov'), type:'Receipt', date:g.date || invToday(), itemId:item.id, warehouseId:mainWh, targetWarehouseId:'', adjustmentDirection:'Increase', qty:1, unitCost:Number(g.total)||0, batchNo:g.supplierInvoiceNo || g.ref || '', expiryDate:'', ref:g.ref || '', notes:`Imported from Procurement GRN ${g.ref || g.id}`, postedBy:'System', procurementGrnId:g.id, createdAt:Date.now() });
  });
  await DB.set('inventory:items', items);
  await DB.set('inventory:movements', movements);
}

function invRenderTab(data){
  const body = document.getElementById('inventoryBody');
  if(App.inventoryTab === 'items') return invRenderItems(body, data);
  if(App.inventoryTab === 'warehouses') return invRenderWarehouses(body, data);
  if(App.inventoryTab === 'stock') return invRenderStock(body, data);
  if(App.inventoryTab === 'movements') return invRenderMovements(body, data);
  if(App.inventoryTab === 'batches') return invRenderBatches(body, data);
  if(App.inventoryTab === 'valuation') return invRenderValuation(body, data);
  if(App.inventoryTab === 'reports') return invRenderReports(body, data);
  return invRenderDashboard(body, data);
}

function invRenderDashboard(body, data){
  const stockValue = data.items.reduce((a,i)=>a+invValueByMethod(data,i),0);
  const low = invLowStockItems(data);
  const expiring = invExpiryRows(data).filter(r=>r.daysToExpiry !== null && r.daysToExpiry <= 60);
  body.innerHTML = `
    <div class="stat-grid inventory-stat-grid">
      <div class="stat-card inventory-kpi"><div class="label">Inventory Items</div><div class="value">${data.items.length}</div></div>
      <div class="stat-card inventory-kpi"><div class="label">Warehouses</div><div class="value">${data.warehouses.length}</div></div>
      <div class="stat-card inventory-kpi"><div class="label">Stock Value</div><div class="value">${invMoney(stockValue)}</div></div>
      <div class="stat-card inventory-kpi warn"><div class="label">Low Stock Alerts</div><div class="value">${low.length}</div></div>
      <div class="stat-card inventory-kpi bad"><div class="label">Expiring Batches</div><div class="value">${expiring.length}</div></div>
    </div>
    <div class="charts-row">
      <div class="panel"><h2>Stock Value by Category</h2><div class="panel-sub">Inventory valuation by item category.</div><div class="chart-box"><canvas id="invCategoryChart"></canvas></div></div>
      <div class="panel"><h2>Quick Actions</h2><div class="panel-sub">Fast entry points for stock control.</div>
        <div class="inventory-action-grid">
          <button class="btn line sm" id="invDashItem">New Item</button>
          <button class="btn line sm" id="invDashReceipt">Stock Receipt</button>
          <button class="btn line sm" id="invDashIssue">Stock Issue</button>
          <button class="btn line sm" id="invDashWarehouse">Warehouse</button>
        </div>
      </div>
    </div>
    <div class="panel">
      <h2>Reorder Alerts</h2>
      <div class="table-wrap"><table>
        <thead><tr><th class="left">Item</th><th>On Hand</th><th>Reorder Level</th><th>Barcode</th></tr></thead>
        <tbody>${low.map(i=>`<tr><td class="left name-cell">${invEsc(i.sku)} - ${invEsc(i.name)}</td><td class="num">${invStockQty(data,i.id)}</td><td class="num">${Number(i.reorderLevel)||0}</td><td class="num">${invEsc(i.barcode)}</td></tr>`).join('') || `<tr><td colspan="4">No low stock alerts.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
  invDrawCategoryChart(data);
  document.getElementById('invDashItem').onclick = ()=> invOpenItemModal(data);
  document.getElementById('invDashReceipt').onclick = ()=> invOpenMovementModal(data, 'Receipt');
  document.getElementById('invDashIssue').onclick = ()=> invOpenMovementModal(data, 'Issue');
  document.getElementById('invDashWarehouse').onclick = ()=> invOpenWarehouseModal(data);
}

function invDrawCategoryChart(data){
  const canvas = document.getElementById('invCategoryChart');
  if(!canvas || !window.Chart) return;
  const labels = INVENTORY_CATEGORIES;
  const values = labels.map(c=> data.items.filter(i=>i.category===c).reduce((a,i)=>a+invValueByMethod(data,i),0));
  new Chart(canvas, {
    type:'bar',
    data:{ labels, datasets:[{ data:values, backgroundColor:'#B9902E', borderRadius:6, maxBarThickness:32 }] },
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true,grid:{color:'#EEE3D0'}},x:{grid:{display:false},ticks:{font:{size:10}}}}}
  });
}

function invRenderItems(body, data){
  body.innerHTML = `
    <div class="panel">
      <div class="inventory-panel-head"><div><h2>Inventory Register</h2><div class="panel-sub">Items, units, barcode, costing method, and reorder settings.</div></div><button class="btn sm" id="invItemAdd">New Item</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th class="left">SKU</th><th class="left">Item</th><th>Category</th><th>Unit</th><th>Costing</th><th>Reorder</th><th>Barcode</th><th>Status</th></tr></thead>
        <tbody>${data.items.map(i=>`<tr><td class="left num">${invEsc(i.sku)}</td><td class="left name-cell">${invEsc(i.name)}</td><td>${invEsc(i.category)}</td><td>${invEsc(i.unit)}</td><td>${invEsc(i.costingMethod)}</td><td class="num">${Number(i.reorderLevel)||0}</td><td class="num">${invEsc(i.barcode)}</td><td>${i.active===false?'Inactive':'Active'}</td></tr>`).join('') || `<tr><td colspan="8">No inventory items yet.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
  document.getElementById('invItemAdd').onclick = ()=> invOpenItemModal(data);
}

function invRenderWarehouses(body, data){
  body.innerHTML = `
    <div class="panel">
      <div class="inventory-panel-head"><div><h2>Warehouses</h2><div class="panel-sub">Stores, stock locations, and warehouse managers.</div></div><button class="btn sm" id="invWhAdd">Add Warehouse</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th class="left">Warehouse</th><th>Location</th><th>Manager</th><th>Stock Value</th><th>Status</th></tr></thead>
        <tbody>${data.warehouses.map(w=>{
          const value = data.items.reduce((a,i)=>a+Math.max(0, invStockQty(data,i.id,w.id))*invAverageUnitCost(data,i.id),0);
          return `<tr><td class="left name-cell">${invEsc(w.name)}</td><td>${invEsc(w.location)}</td><td>${invEsc(w.manager)}</td><td class="num">${invMoney(value)}</td><td>${w.active===false?'Inactive':'Active'}</td></tr>`;
        }).join('')}</tbody>
      </table></div>
    </div>
  `;
  document.getElementById('invWhAdd').onclick = ()=> invOpenWarehouseModal(data);
}

function invRenderStock(body, data){
  body.innerHTML = `
    <div class="panel">
      <h2>Stock Levels</h2><div class="panel-sub">Current stock by item and warehouse with reorder alerts.</div>
      <div class="table-wrap"><table>
        <thead><tr><th class="left">Item</th>${data.warehouses.map(w=>`<th>${invEsc(w.name)}</th>`).join('')}<th>Total</th><th>Reorder</th><th>Status</th></tr></thead>
        <tbody>${data.items.map(i=>{
          const total = invStockQty(data,i.id);
          const low = total <= (Number(i.reorderLevel)||0);
          return `<tr><td class="left name-cell">${invEsc(i.sku)} - ${invEsc(i.name)}</td>${data.warehouses.map(w=>`<td class="num">${invStockQty(data,i.id,w.id)}</td>`).join('')}<td class="num">${total}</td><td class="num">${Number(i.reorderLevel)||0}</td><td>${low?'<span class="badge grade-C">Reorder</span>':'<span class="badge grade-A">OK</span>'}</td></tr>`;
        }).join('') || `<tr><td colspan="${data.warehouses.length+4}">No inventory items yet.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
}

function invRenderMovements(body, data){
  body.innerHTML = `
    <div class="panel">
      <div class="inventory-panel-head"><div><h2>Inventory Journals</h2><div class="panel-sub">Receipts, issues, transfers, and adjustments.</div></div><button class="btn sm" id="invMoveAdd">New Movement</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Date</th><th>Type</th><th class="left">Item</th><th>Warehouse</th><th>Target</th><th>Qty</th><th>Unit Cost</th><th>Batch</th><th class="left">Reference</th></tr></thead>
        <tbody>${data.movements.map(m=>`<tr><td>${fmtDate(m.date)}</td><td>${invEsc(m.type)}</td><td class="left name-cell">${invEsc(invItemName(data,m.itemId))}</td><td>${invEsc(invWarehouseName(data,m.warehouseId))}</td><td>${invEsc(invWarehouseName(data,m.targetWarehouseId))}</td><td class="num">${Number(m.qty)||0}</td><td class="num">${invMoney(m.unitCost)}</td><td>${invEsc(m.batchNo||'')}</td><td class="left">${invEsc(m.ref||'')}</td></tr>`).join('') || `<tr><td colspan="9">No inventory movements yet.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
  document.getElementById('invMoveAdd').onclick = ()=> invOpenMovementModal(data);
}

function invRenderBatches(body, data){
  const rows = invExpiryRows(data);
  body.innerHTML = `
    <div class="panel">
      <h2>Batch Numbers & Expiry Dates</h2><div class="panel-sub">Track batches and expiry risk for consumables.</div>
      <div class="table-wrap"><table>
        <thead><tr><th class="left">Item</th><th>Batch</th><th>Warehouse</th><th>Qty</th><th>Expiry</th><th>Days</th><th>Status</th></tr></thead>
        <tbody>${rows.map(r=>{
          const danger = r.daysToExpiry !== null && r.daysToExpiry <= 30;
          return `<tr><td class="left name-cell">${invEsc(invItemName(data,r.itemId))}</td><td>${invEsc(r.batchNo||'')}</td><td>${invEsc(invWarehouseName(data,r.warehouseId))}</td><td class="num">${Number(r.qty)||0}</td><td>${fmtDate(r.expiryDate)}</td><td class="num">${r.daysToExpiry===null?'--':r.daysToExpiry}</td><td>${danger?'<span class="badge grade-C">Expiring</span>':'<span class="badge grade-A">OK</span>'}</td></tr>`;
        }).join('') || `<tr><td colspan="7">No batch or expiry records yet.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
}

function invRenderValuation(body, data){
  body.innerHTML = `
    <div class="panel">
      <h2>Stock Valuation</h2><div class="panel-sub">FIFO, LIFO, and Average Cost valuation by item.</div>
      <div class="table-wrap"><table>
        <thead><tr><th class="left">Item</th><th>Method</th><th>Qty</th><th>Average Cost</th><th>Inventory Value</th></tr></thead>
        <tbody>${data.items.map(i=>`<tr><td class="left name-cell">${invEsc(i.sku)} - ${invEsc(i.name)}</td><td>${invEsc(i.costingMethod)}</td><td class="num">${invStockQty(data,i.id)}</td><td class="num">${invMoney(invAverageUnitCost(data,i.id))}</td><td class="num">${invMoney(invValueByMethod(data,i))}</td></tr>`).join('') || `<tr><td colspan="5">No inventory items yet.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
}

function invRenderReports(body, data){
  body.innerHTML = `
    <div class="panel">
      <div class="inventory-panel-head"><div><h2>Inventory Reports</h2><div class="panel-sub">Stock register, warehouse stock, valuation, reorder, batch, and expiry reports.</div></div>
        <div class="head-actions"><button class="btn line sm" id="invReportPrint">Print</button><button class="btn line sm" id="invReportPdf">PDF</button><button class="btn sm" id="invReportExcel">Export</button></div>
      </div>
      <div class="table-wrap">${invReportHtml(data).replace(/^<h1>.*?<\/div>/,'')}</div>
    </div>
    <div class="panel">
      <h2>Barcode Labels</h2><div class="panel-sub">Printable labels for stock items.</div>
      <div class="inventory-label-grid">${data.items.map(i=>`<div class="inventory-label"><b>${invEsc(i.sku)}</b><span>${invEsc(i.name)}</span><code>${invEsc(i.barcode)}</code></div>`).join('') || '<div class="empty-note">No barcode labels yet.</div>'}</div>
    </div>
  `;
  document.getElementById('invReportPrint').onclick = ()=> invPrint(data);
  document.getElementById('invReportPdf').onclick = ()=> invExportPdf(data);
  document.getElementById('invReportExcel').onclick = ()=> invExportExcel(data);
}

function invOpenItemModal(data){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>New Inventory Item</h3><div class="sub">Create stock item, costing method, barcode, and reorder level.</div></div><button class="modal-close" id="iiClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Item name</label><input id="iiName"></div>
        <div class="field"><label>Category</label><select id="iiCategory">${INVENTORY_CATEGORIES.map(c=>`<option>${c}</option>`).join('')}</select></div>
        <div class="field"><label>Unit</label><select id="iiUnit">${INVENTORY_UNITS.map(u=>`<option>${u}</option>`).join('')}</select></div>
        <div class="field"><label>Costing method</label><select id="iiCosting">${INVENTORY_COSTING.map(c=>`<option>${c}</option>`).join('')}</select></div>
        <div class="field"><label>Reorder level</label><input type="number" min="0" id="iiReorder" value="0"></div>
        <div class="field"><label>Opening cost</label><input type="number" min="0" step="0.01" id="iiCost" value="0"></div>
      </div>
      <div id="iiError" class="inventory-error" style="display:none;"></div>
      <div class="modal-actions"><button class="btn line sm" id="iiCancel">Cancel</button><button class="btn sm" id="iiSave">Save Item</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('iiClose').onclick = closeModal;
  document.getElementById('iiCancel').onclick = closeModal;
  document.getElementById('iiSave').onclick = async ()=>{
    const name = document.getElementById('iiName').value.trim();
    if(!name){ const e=document.getElementById('iiError'); e.textContent='Enter item name.'; e.style.display='block'; return; }
    const items = await DB.get('inventory:items', []);
    const seq = String(items.length + 1).padStart(4,'0');
    const sku = 'INV-' + seq;
    items.push({ id:invId('item'), sku, name, category:document.getElementById('iiCategory').value, unit:document.getElementById('iiUnit').value, costingMethod:document.getElementById('iiCosting').value, reorderLevel:invNum(document.getElementById('iiReorder').value), standardCost:invNum(document.getElementById('iiCost').value), barcode:'BC-' + sku + '-' + Date.now().toString().slice(-5), active:true, createdAt:Date.now() });
    await DB.set('inventory:items', items);
    await logAction(`Created inventory item ${sku} - ${name}`);
    closeModal(); renderInventory();
  };
}

function invOpenWarehouseModal(data){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Add Warehouse</h3><div class="sub">Create a store or stock location.</div></div><button class="modal-close" id="iwClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Name</label><input id="iwName"></div>
        <div class="field"><label>Location</label><input id="iwLocation"></div>
        <div class="field"><label>Manager</label><input id="iwManager"></div>
      </div>
      <div class="modal-actions"><button class="btn line sm" id="iwCancel">Cancel</button><button class="btn sm" id="iwSave">Save Warehouse</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('iwClose').onclick = closeModal;
  document.getElementById('iwCancel').onclick = closeModal;
  document.getElementById('iwSave').onclick = async ()=>{
    const name = document.getElementById('iwName').value.trim();
    if(!name){ alert('Enter warehouse name.'); return; }
    const warehouses = await DB.get('inventory:warehouses', []);
    warehouses.push({ id:invId('wh'), name, location:document.getElementById('iwLocation').value.trim(), manager:document.getElementById('iwManager').value.trim(), active:true, createdAt:Date.now() });
    await DB.set('inventory:warehouses', warehouses);
    closeModal(); renderInventory();
  };
}

function invOpenMovementModal(data, type){
  const defaultType = type || 'Receipt';
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Inventory Movement</h3><div class="sub">Post receipt, issue, transfer, or adjustment.</div></div><button class="modal-close" id="imClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Type</label><select id="imType">${INVENTORY_MOVEMENT_TYPES.map(t=>`<option ${t===defaultType?'selected':''}>${t}</option>`).join('')}</select></div>
        <div class="field"><label>Date</label><input type="date" id="imDate" value="${invToday()}"></div>
        <div class="field" style="grid-column:1/-1;"><label>Item</label><select id="imItem">${data.items.map(i=>`<option value="${i.id}">${invEsc(i.sku)} - ${invEsc(i.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Warehouse</label><select id="imWarehouse">${data.warehouses.map(w=>`<option value="${w.id}">${invEsc(w.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Target warehouse</label><select id="imTarget"><option value="">None</option>${data.warehouses.map(w=>`<option value="${w.id}">${invEsc(w.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Adjustment direction</label><select id="imDirection"><option>Increase</option><option>Decrease</option></select></div>
        <div class="field"><label>Quantity</label><input type="number" min="0" step="0.01" id="imQty"></div>
        <div class="field"><label>Unit cost</label><input type="number" min="0" step="0.01" id="imCost"></div>
        <div class="field"><label>Batch no.</label><input id="imBatch"></div>
        <div class="field"><label>Expiry date</label><input type="date" id="imExpiry"></div>
        <div class="field"><label>Reference</label><input id="imRef" value="STK-${Date.now().toString().slice(-6)}"></div>
        <div class="field"><label>Notes</label><input id="imNotes"></div>
      </div>
      <div id="imError" class="inventory-error" style="display:none;"></div>
      <div class="modal-actions"><button class="btn line sm" id="imCancel">Cancel</button><button class="btn sm" id="imSave" ${data.items.length?'':'disabled'}>Post Movement</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('imClose').onclick = closeModal;
  document.getElementById('imCancel').onclick = closeModal;
  document.getElementById('imSave').onclick = async ()=>{
    const mType = document.getElementById('imType').value;
    const qty = invNum(document.getElementById('imQty').value);
    const warehouseId = document.getElementById('imWarehouse').value;
    const targetWarehouseId = document.getElementById('imTarget').value;
    if(qty <= 0 || (mType==='Transfer' && (!targetWarehouseId || targetWarehouseId===warehouseId))){
      const e=document.getElementById('imError'); e.textContent='Enter a valid quantity. Transfers need a different target warehouse.'; e.style.display='block'; return;
    }
    const movements = await DB.get('inventory:movements', []);
    movements.unshift({ id:invId('mov'), type:mType, date:document.getElementById('imDate').value, itemId:document.getElementById('imItem').value, warehouseId, targetWarehouseId, adjustmentDirection:document.getElementById('imDirection').value, qty, unitCost:invNum(document.getElementById('imCost').value), batchNo:document.getElementById('imBatch').value.trim(), expiryDate:document.getElementById('imExpiry').value, ref:document.getElementById('imRef').value.trim(), notes:document.getElementById('imNotes').value.trim(), postedBy:(App.session&&App.session.name)||'Stores', createdAt:Date.now() });
    await DB.set('inventory:movements', movements);
    await logAction(`Posted inventory ${mType.toLowerCase()} movement`);
    closeModal(); renderInventory();
  };
}
