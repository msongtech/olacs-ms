const PROCUREMENT_TABS = [
  { key:'dashboard', label:'Dashboard' },
  { key:'requisitions', label:'Requisitions' },
  { key:'rfqs', label:'RFQs & Quotes' },
  { key:'orders', label:'Purchase Orders' },
  { key:'receiving', label:'Goods Received' },
  { key:'suppliers', label:'Suppliers' },
  { key:'approvals', label:'Approvals' },
  { key:'reports', label:'Reports' }
];
const PROCUREMENT_CATEGORIES = ['Teaching Materials','Utilities','Repairs and Maintenance','ICT Equipment','Office Supplies','Food and Boarding','Transport','Other'];

function procurementId(prefix){ return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,7); }
function procurementToday(){ return new Date().toISOString().slice(0,10); }
function procurementMoney(n){ return 'ZMW ' + (Number(n)||0).toLocaleString('en-ZM', {minimumFractionDigits:2, maximumFractionDigits:2}); }
function procurementNum(v){ return Math.max(0, Number(v)||0); }
function procurementEsc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

async function procurementEnsureData(){
  let suppliers = await DB.get('procurement:suppliers', null);
  if(!suppliers){
    suppliers = [];
    await DB.set('procurement:suppliers', suppliers);
  }
  let requisitions = await DB.get('procurement:requisitions', null);
  if(!requisitions){
    requisitions = [];
    await DB.set('procurement:requisitions', requisitions);
  }
  let rfqs = await DB.get('procurement:rfqs', null);
  if(!rfqs){
    rfqs = [];
    await DB.set('procurement:rfqs', rfqs);
  }
  let quotations = await DB.get('procurement:quotations', null);
  if(!quotations){
    quotations = [];
    await DB.set('procurement:quotations', quotations);
  }
  let purchaseOrders = await DB.get('procurement:purchaseOrders', null);
  if(!purchaseOrders){
    purchaseOrders = [];
    await DB.set('procurement:purchaseOrders', purchaseOrders);
  }
  let goodsReceipts = await DB.get('procurement:goodsReceipts', null);
  if(!goodsReceipts){
    goodsReceipts = [];
    await DB.set('procurement:goodsReceipts', goodsReceipts);
  }
  return { suppliers, requisitions, rfqs, quotations, purchaseOrders, goodsReceipts };
}

function procurementStatusBadge(status){
  const cls = status === 'Approved' || status === 'Received' || status === 'Closed' ? 'grade-A' :
    status === 'Rejected' || status === 'Cancelled' ? 'grade-C' :
    status === 'Part Received' || status === 'Issued' ? 'grade-Bplus' : 'grade-dash';
  return `<span class="badge ${cls}">${procurementEsc(status)}</span>`;
}
function procurementSupplierName(data, supplierId){
  const supplier = data.suppliers.find(s=>s.id===supplierId);
  return supplier ? supplier.name : 'Unassigned';
}
function procurementReqTotal(req){ return (req.items||[]).reduce((a,it)=>a+(Number(it.qty)||0)*(Number(it.unitCost)||0),0); }
function procurementPoTotal(po){ return (po.items||[]).reduce((a,it)=>a+(Number(it.qty)||0)*(Number(it.unitCost)||0),0); }
function procurementPendingApprovals(data){
  return [
    ...data.requisitions.filter(r=>r.status==='Pending Approval').map(r=>({type:'Requisition', id:r.id, ref:r.ref, title:r.title, amount:procurementReqTotal(r), requestedBy:r.requestedBy, date:r.date})),
    ...data.purchaseOrders.filter(p=>p.status==='Pending Approval').map(p=>({type:'Purchase Order', id:p.id, ref:p.ref, title:p.title, amount:procurementPoTotal(p), requestedBy:p.createdBy, date:p.date}))
  ];
}
function procurementReportRows(data){
  return data.purchaseOrders.map(po=>{
    const grns = data.goodsReceipts.filter(g=>g.poId===po.id);
    const received = grns.reduce((a,g)=>a+(Number(g.total)||0),0);
    return [
      po.ref,
      fmtDate(po.date),
      procurementSupplierName(data, po.supplierId),
      po.title,
      po.status,
      procurementMoney(procurementPoTotal(po)),
      procurementMoney(received),
      grns.length
    ];
  });
}
function procurementCurrentReportHtml(data){
  const headers = ['PO','Date','Supplier','Title','Status','PO Total','Received Value','GRNs'];
  const rows = procurementReportRows(data);
  return `<h1>Procurement Report</h1><div class="meta">${SETTINGS.schoolName} - ${currentTermName()} - ${fmtDate(procurementToday())}</div>
    <table><thead><tr>${headers.map(h=>`<th class="${h==='Supplier'||h==='Title'?'left':''}">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r=>`<tr>${r.map((c,i)=>`<td class="${i===2||i===3?'left':''}">${procurementEsc(c)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${headers.length}">No procurement records.</td></tr>`}</tbody></table>`;
}
function procurementExportExcel(data){
  Export.toExcel(['PO','Date','Supplier','Title','Status','PO Total','Received Value','GRNs'], procurementReportRows(data), 'procurement_report.xlsx', 'Procurement');
}
function procurementExportPdf(data){
  Export.toPDF('Procurement Report', ['PO','Date','Supplier','Title','Status','PO Total','Received Value','GRNs'], procurementReportRows(data), 'procurement_report.pdf');
}
function procurementPrint(data){
  Export.printSection(procurementCurrentReportHtml(data), 'Procurement Report', 'landscape');
}

async function renderProcurement(){
  const main = document.getElementById('mainArea');
  main.innerHTML = `<div style="text-align:center;padding:40px;color:var(--ink-soft);">Loading procurement workspace&hellip;</div>`;
  const data = await procurementEnsureData();
  App.procurementTab = App.procurementTab || 'dashboard';
  main.innerHTML = `
    <div class="page-head procurement-head">
      <div><h1>Procurement ERP</h1><div class="meta">Phase 2 Enterprise procurement workflow &middot; ${currentTermName()}</div></div>
      <div class="head-actions">
        <button class="btn line sm" id="procPrintBtn">Print</button>
        <button class="btn line sm" id="procReportsBtn">Reports</button>
        <button class="btn line sm" id="procExportBtn">Export</button>
        <button class="btn sm" id="procNewReqBtn">New Requisition</button>
      </div>
    </div>
    <div class="procurement-tabs">
      ${PROCUREMENT_TABS.map(t=>`<button class="procurement-tab ${App.procurementTab===t.key?'active':''}" data-procurement-tab="${t.key}">${t.label}</button>`).join('')}
    </div>
    <div id="procurementBody"></div>
  `;
  document.querySelectorAll('[data-procurement-tab]').forEach(btn=> btn.onclick = async ()=>{
    App.procurementTab = btn.dataset.procurementTab;
    await renderProcurement();
  });
  document.getElementById('procPrintBtn').onclick = ()=> procurementPrint(data);
  document.getElementById('procReportsBtn').onclick = async ()=>{ App.procurementTab = 'reports'; await renderProcurement(); };
  document.getElementById('procExportBtn').onclick = ()=> procurementExportExcel(data);
  document.getElementById('procNewReqBtn').onclick = ()=> procurementOpenRequisitionModal(data);
  procurementRenderTab(data);
}

function procurementRenderTab(data){
  const body = document.getElementById('procurementBody');
  if(App.procurementTab === 'requisitions') return procurementRenderRequisitions(body, data);
  if(App.procurementTab === 'rfqs') return procurementRenderRfqs(body, data);
  if(App.procurementTab === 'orders') return procurementRenderOrders(body, data);
  if(App.procurementTab === 'receiving') return procurementRenderReceiving(body, data);
  if(App.procurementTab === 'suppliers') return procurementRenderSuppliers(body, data);
  if(App.procurementTab === 'approvals') return procurementRenderApprovals(body, data);
  if(App.procurementTab === 'reports') return procurementRenderReports(body, data);
  return procurementRenderDashboard(body, data);
}

function procurementRenderDashboard(body, data){
  const pending = procurementPendingApprovals(data);
  const openOrders = data.purchaseOrders.filter(p=>!['Received','Closed','Cancelled'].includes(p.status));
  const poValue = data.purchaseOrders.reduce((a,p)=>a+procurementPoTotal(p),0);
  const receivedValue = data.goodsReceipts.reduce((a,g)=>a+(Number(g.total)||0),0);
  body.innerHTML = `
    <div class="stat-grid procurement-stat-grid">
      <div class="stat-card procurement-kpi"><div class="label">Pending Approvals</div><div class="value">${pending.length}</div></div>
      <div class="stat-card procurement-kpi"><div class="label">Open Purchase Orders</div><div class="value">${openOrders.length}</div></div>
      <div class="stat-card procurement-kpi"><div class="label">Supplier Database</div><div class="value">${data.suppliers.length}</div></div>
      <div class="stat-card procurement-kpi"><div class="label">PO Value</div><div class="value">${procurementMoney(poValue)}</div></div>
      <div class="stat-card procurement-kpi"><div class="label">Received Value</div><div class="value">${procurementMoney(receivedValue)}</div></div>
    </div>
    <div class="charts-row">
      <div class="panel">
        <div class="procurement-panel-head"><div><h2>Procurement Pipeline</h2><div class="panel-sub">Requisitions through RFQ, purchase order, receiving, and finance payable.</div></div></div>
        <div class="procurement-flow">
          <div><b>${data.requisitions.length}</b><span>Requisitions</span></div>
          <div><b>${data.rfqs.length}</b><span>RFQs</span></div>
          <div><b>${data.purchaseOrders.length}</b><span>Purchase Orders</span></div>
          <div><b>${data.goodsReceipts.length}</b><span>GRNs</span></div>
        </div>
      </div>
      <div class="panel">
        <h2>Next Actions</h2><div class="panel-sub">Fast entry points for the procurement team.</div>
        <div class="procurement-action-grid">
          <button class="btn line sm" id="procDashReq">Requisition</button>
          <button class="btn line sm" id="procDashRfq">RFQ</button>
          <button class="btn line sm" id="procDashPo">Purchase Order</button>
          <button class="btn line sm" id="procDashGrn">Receive Goods</button>
        </div>
      </div>
    </div>
    <div class="panel">
      <h2>Pending Approval Queue</h2>
      <div class="table-wrap"><table>
        <thead><tr><th>Type</th><th class="left">Reference</th><th class="left">Title</th><th>Amount</th><th>Requested By</th><th>Date</th></tr></thead>
        <tbody>${pending.map(p=>`<tr><td>${p.type}</td><td class="left num">${procurementEsc(p.ref)}</td><td class="left name-cell">${procurementEsc(p.title)}</td><td class="num">${procurementMoney(p.amount)}</td><td>${procurementEsc(p.requestedBy||'')}</td><td>${fmtDate(p.date)}</td></tr>`).join('') || `<tr><td colspan="6">No approval items pending.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
  document.getElementById('procDashReq').onclick = ()=> procurementOpenRequisitionModal(data);
  document.getElementById('procDashRfq').onclick = ()=> procurementOpenRfqModal(data);
  document.getElementById('procDashPo').onclick = ()=> procurementOpenPoModal(data);
  document.getElementById('procDashGrn').onclick = ()=> procurementOpenGrnModal(data);
}

function procurementRenderRequisitions(body, data){
  body.innerHTML = `
    <div class="panel">
      <div class="procurement-panel-head"><div><h2>Purchase Requisitions</h2><div class="panel-sub">Department requests with estimated costs and approval workflow.</div></div><button class="btn sm" id="procReqAddBtn">New Requisition</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Date</th><th class="left">Reference</th><th class="left">Title</th><th>Department</th><th>Category</th><th>Amount</th><th>Status</th><th></th></tr></thead>
        <tbody>${data.requisitions.map(r=>`<tr>
          <td>${fmtDate(r.date)}</td><td class="left num">${procurementEsc(r.ref)}</td><td class="left name-cell">${procurementEsc(r.title)}</td><td>${procurementEsc(r.department)}</td><td>${procurementEsc(r.category)}</td><td class="num">${procurementMoney(procurementReqTotal(r))}</td><td>${procurementStatusBadge(r.status)}</td>
          <td>${r.status==='Approved'? `<button class="btn line sm" data-req-po="${r.id}">Make PO</button>` : ''}</td>
        </tr>`).join('') || `<tr><td colspan="8">No purchase requisitions yet.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
  document.getElementById('procReqAddBtn').onclick = ()=> procurementOpenRequisitionModal(data);
  body.querySelectorAll('[data-req-po]').forEach(btn=> btn.onclick = ()=> procurementOpenPoModal(data, btn.dataset.reqPo));
}

function procurementRenderRfqs(body, data){
  body.innerHTML = `
    <div class="panel">
      <div class="procurement-panel-head"><div><h2>RFQs & Quotation Comparison</h2><div class="panel-sub">Request quotes, compare suppliers, and select the best bid.</div></div><button class="btn sm" id="procRfqAddBtn">New RFQ</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Date</th><th class="left">RFQ</th><th class="left">Title</th><th>Closing</th><th>Quotes</th><th>Best Quote</th><th>Status</th><th></th></tr></thead>
        <tbody>${data.rfqs.map(r=>{
          const quotes = data.quotations.filter(q=>q.rfqId===r.id);
          const best = quotes.slice().sort((a,b)=>(Number(a.amount)||0)-(Number(b.amount)||0))[0];
          return `<tr><td>${fmtDate(r.date)}</td><td class="left num">${procurementEsc(r.ref)}</td><td class="left name-cell">${procurementEsc(r.title)}</td><td>${fmtDate(r.closingDate)}</td><td>${quotes.length}</td><td class="num">${best? procurementMoney(best.amount):'--'}</td><td>${procurementStatusBadge(r.status)}</td><td><button class="btn line sm" data-rfq-quote="${r.id}">Add Quote</button></td></tr>`;
        }).join('') || `<tr><td colspan="8">No RFQs yet.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
  document.getElementById('procRfqAddBtn').onclick = ()=> procurementOpenRfqModal(data);
  body.querySelectorAll('[data-rfq-quote]').forEach(btn=> btn.onclick = ()=> procurementOpenQuoteModal(data, btn.dataset.rfqQuote));
}

function procurementRenderOrders(body, data){
  body.innerHTML = `
    <div class="panel">
      <div class="procurement-panel-head"><div><h2>Purchase Orders</h2><div class="panel-sub">Approved commitments sent to suppliers.</div></div><button class="btn sm" id="procPoAddBtn">New Purchase Order</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Date</th><th class="left">PO</th><th class="left">Supplier</th><th class="left">Title</th><th>Total</th><th>Status</th><th></th></tr></thead>
        <tbody>${data.purchaseOrders.map(p=>`<tr>
          <td>${fmtDate(p.date)}</td><td class="left num">${procurementEsc(p.ref)}</td><td class="left">${procurementEsc(procurementSupplierName(data,p.supplierId))}</td><td class="left name-cell">${procurementEsc(p.title)}</td><td class="num">${procurementMoney(procurementPoTotal(p))}</td><td>${procurementStatusBadge(p.status)}</td>
          <td>${['Approved','Issued','Part Received'].includes(p.status)? `<button class="btn line sm" data-po-grn="${p.id}">Receive</button>` : ''}</td>
        </tr>`).join('') || `<tr><td colspan="7">No purchase orders yet.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
  document.getElementById('procPoAddBtn').onclick = ()=> procurementOpenPoModal(data);
  body.querySelectorAll('[data-po-grn]').forEach(btn=> btn.onclick = ()=> procurementOpenGrnModal(data, btn.dataset.poGrn));
}

function procurementRenderReceiving(body, data){
  body.innerHTML = `
    <div class="panel">
      <div class="procurement-panel-head"><div><h2>Goods Received Notes</h2><div class="panel-sub">Receiving posts optional supplier bills into Finance Accounts Payable.</div></div><button class="btn sm" id="procGrnAddBtn">Receive Goods</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Date</th><th class="left">GRN</th><th class="left">PO</th><th class="left">Supplier</th><th>Total</th><th>Bill Posted</th><th class="left">Received By</th></tr></thead>
        <tbody>${data.goodsReceipts.map(g=>{
          const po = data.purchaseOrders.find(p=>p.id===g.poId);
          return `<tr><td>${fmtDate(g.date)}</td><td class="left num">${procurementEsc(g.ref)}</td><td class="left num">${po?procurementEsc(po.ref):''}</td><td class="left">${procurementEsc(g.supplierName)}</td><td class="num">${procurementMoney(g.total)}</td><td>${g.financeBillId?'Yes':'No'}</td><td class="left">${procurementEsc(g.receivedBy||'')}</td></tr>`;
        }).join('') || `<tr><td colspan="7">No goods received notes yet.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
  document.getElementById('procGrnAddBtn').onclick = ()=> procurementOpenGrnModal(data);
}

function procurementRenderSuppliers(body, data){
  body.innerHTML = `
    <div class="panel">
      <div class="procurement-panel-head"><div><h2>Supplier Database</h2><div class="panel-sub">Supplier contacts, categories, rating, and performance notes.</div></div><button class="btn sm" id="procSupplierAddBtn">Add Supplier</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th class="left">Supplier</th><th>Category</th><th>Phone</th><th>Email</th><th>Rating</th><th class="left">Notes</th></tr></thead>
        <tbody>${data.suppliers.map(s=>`<tr><td class="left name-cell">${procurementEsc(s.name)}</td><td>${procurementEsc(s.category||'')}</td><td>${procurementEsc(s.phone||'')}</td><td>${procurementEsc(s.email||'')}</td><td>${procurementEsc(s.rating||'Unrated')}</td><td class="left">${procurementEsc(s.notes||'')}</td></tr>`).join('') || `<tr><td colspan="6">No suppliers yet.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
  document.getElementById('procSupplierAddBtn').onclick = ()=> procurementOpenSupplierModal(data);
}

function procurementRenderApprovals(body, data){
  const pending = procurementPendingApprovals(data);
  body.innerHTML = `
    <div class="panel">
      <h2>Approval Workflow</h2><div class="panel-sub">Approve or reject pending requisitions and purchase orders.</div>
      <div class="table-wrap"><table>
        <thead><tr><th>Type</th><th class="left">Reference</th><th class="left">Title</th><th>Amount</th><th>Requested By</th><th>Date</th><th></th></tr></thead>
        <tbody>${pending.map(p=>`<tr><td>${p.type}</td><td class="left num">${procurementEsc(p.ref)}</td><td class="left name-cell">${procurementEsc(p.title)}</td><td class="num">${procurementMoney(p.amount)}</td><td>${procurementEsc(p.requestedBy||'')}</td><td>${fmtDate(p.date)}</td><td><button class="btn sm" data-proc-approve="${p.type}:${p.id}">Approve</button> <button class="btn line sm" data-proc-reject="${p.type}:${p.id}">Reject</button></td></tr>`).join('') || `<tr><td colspan="7">Nothing pending approval.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
  body.querySelectorAll('[data-proc-approve]').forEach(btn=> btn.onclick = async ()=> procurementSetApproval(data, btn.dataset.procApprove, true));
  body.querySelectorAll('[data-proc-reject]').forEach(btn=> btn.onclick = async ()=> procurementSetApproval(data, btn.dataset.procReject, false));
}

function procurementRenderReports(body, data){
  body.innerHTML = `
    <div class="panel">
      <div class="procurement-panel-head">
        <div><h2>Procurement Reports</h2><div class="panel-sub">Purchase order register with received value. Use Print, PDF, or Excel export.</div></div>
        <div class="head-actions"><button class="btn line sm" id="procReportPrint">Print</button><button class="btn line sm" id="procReportPdf">PDF</button><button class="btn sm" id="procReportExcel">Export</button></div>
      </div>
      <div class="table-wrap" id="procReportTable">${procurementCurrentReportHtml(data).replace(/^<h1>.*?<\/div>/,'')}</div>
    </div>
  `;
  document.getElementById('procReportPrint').onclick = ()=> procurementPrint(data);
  document.getElementById('procReportPdf').onclick = ()=> procurementExportPdf(data);
  document.getElementById('procReportExcel').onclick = ()=> procurementExportExcel(data);
}

function procurementItemRowsHtml(items){
  const rows = items && items.length ? items : [{description:'', qty:1, unitCost:0}];
  return rows.map((it,i)=>`<div class="procurement-item-row">
    <input data-pitem="description" placeholder="Item description" value="${procurementEsc(it.description||'')}">
    <input data-pitem="qty" type="number" min="0" step="1" value="${Number(it.qty)||1}">
    <input data-pitem="unitCost" type="number" min="0" step="0.01" value="${Number(it.unitCost)||0}">
  </div>`).join('');
}
function procurementCollectItems(){
  return Array.from(document.querySelectorAll('.procurement-item-row')).map(row=>({
    description:row.querySelector('[data-pitem="description"]').value.trim(),
    qty:procurementNum(row.querySelector('[data-pitem="qty"]').value),
    unitCost:procurementNum(row.querySelector('[data-pitem="unitCost"]').value)
  })).filter(i=>i.description && i.qty>0);
}

function procurementOpenRequisitionModal(data){
  let rowCount = 1;
  document.getElementById('modalCard').className = 'modal wide';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>New Purchase Requisition</h3><div class="sub">Create a department request and send it for approval.</div></div><button class="modal-close" id="prClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Title</label><input id="prTitle"></div>
        <div class="field"><label>Department</label><input id="prDepartment" value="Administration"></div>
        <div class="field"><label>Category</label><select id="prCategory">${PROCUREMENT_CATEGORIES.map(c=>`<option>${c}</option>`).join('')}</select></div>
        <div class="field"><label>Needed by</label><input type="date" id="prNeeded"></div>
        <div class="field" style="grid-column:1/-1;"><label>Justification</label><input id="prJustification"></div>
      </div>
      <div class="procurement-item-head"><span>Item</span><span>Qty</span><span>Unit Cost</span></div>
      <div id="prItems">${procurementItemRowsHtml()}</div>
      <button class="btn line sm" id="prAddItem" style="margin-top:8px;">Add Item</button>
      <div id="prError" class="procurement-error" style="display:none;"></div>
      <div class="modal-actions"><button class="btn line sm" id="prCancel">Cancel</button><button class="btn sm" id="prSave">Submit</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('prClose').onclick = closeModal;
  document.getElementById('prCancel').onclick = closeModal;
  document.getElementById('prAddItem').onclick = ()=>{ rowCount++; document.getElementById('prItems').insertAdjacentHTML('beforeend', procurementItemRowsHtml([{description:'', qty:1, unitCost:0}])); };
  document.getElementById('prSave').onclick = async ()=>{
    const title = document.getElementById('prTitle').value.trim();
    const items = procurementCollectItems();
    if(!title || !items.length){ const e=document.getElementById('prError'); e.textContent='Enter a title and at least one item.'; e.style.display='block'; return; }
    const requisitions = await DB.get('procurement:requisitions', []);
    requisitions.unshift({ id:procurementId('req'), ref:'REQ-' + Date.now().toString().slice(-6), date:procurementToday(), title, department:document.getElementById('prDepartment').value.trim(), category:document.getElementById('prCategory').value, neededBy:document.getElementById('prNeeded').value, justification:document.getElementById('prJustification').value.trim(), items, status:'Pending Approval', requestedBy:(App.session&&App.session.name)||'Procurement', createdAt:Date.now() });
    await DB.set('procurement:requisitions', requisitions);
    await logAction(`Submitted purchase requisition: ${title}`);
    closeModal(); renderProcurement();
  };
}

function procurementOpenSupplierModal(data){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Add Supplier</h3><div class="sub">Supplier profile for procurement and finance payables.</div></div><button class="modal-close" id="psClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Name</label><input id="psName"></div>
        <div class="field"><label>Category</label><input id="psCategory"></div>
        <div class="field"><label>Phone</label><input id="psPhone"></div>
        <div class="field"><label>Email</label><input id="psEmail"></div>
        <div class="field"><label>Rating</label><select id="psRating"><option>Unrated</option><option>A</option><option>B</option><option>C</option></select></div>
        <div class="field"><label>Notes</label><input id="psNotes"></div>
      </div>
      <div class="modal-actions"><button class="btn line sm" id="psCancel">Cancel</button><button class="btn sm" id="psSave">Save Supplier</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('psClose').onclick = closeModal;
  document.getElementById('psCancel').onclick = closeModal;
  document.getElementById('psSave').onclick = async ()=>{
    const name = document.getElementById('psName').value.trim();
    if(!name){ alert('Enter supplier name.'); return; }
    const suppliers = await DB.get('procurement:suppliers', []);
    const supplier = { id:procurementId('sup'), name, category:document.getElementById('psCategory').value.trim(), phone:document.getElementById('psPhone').value.trim(), email:document.getElementById('psEmail').value.trim(), rating:document.getElementById('psRating').value, notes:document.getElementById('psNotes').value.trim(), createdAt:Date.now() };
    suppliers.push(supplier);
    await DB.set('procurement:suppliers', suppliers);
    const financeSuppliers = await DB.get('finance:suppliers', []);
    if(!financeSuppliers.some(s=>s.name.toLowerCase()===name.toLowerCase())){
      financeSuppliers.push({ id:supplier.id, name, rating:supplier.rating, createdAt:Date.now() });
      await DB.set('finance:suppliers', financeSuppliers);
    }
    await logAction(`Added supplier ${name}`);
    closeModal(); renderProcurement();
  };
}

function procurementOpenRfqModal(data){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>New RFQ</h3><div class="sub">Request supplier quotations.</div></div><button class="modal-close" id="rfqClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Title</label><input id="rfqTitle"></div>
        <div class="field"><label>Closing date</label><input type="date" id="rfqClosing"></div>
        <div class="field" style="grid-column:1/-1;"><label>Description</label><input id="rfqDescription"></div>
      </div>
      <div class="modal-actions"><button class="btn line sm" id="rfqCancel">Cancel</button><button class="btn sm" id="rfqSave">Create RFQ</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('rfqClose').onclick = closeModal;
  document.getElementById('rfqCancel').onclick = closeModal;
  document.getElementById('rfqSave').onclick = async ()=>{
    const title = document.getElementById('rfqTitle').value.trim();
    if(!title){ alert('Enter RFQ title.'); return; }
    const rfqs = await DB.get('procurement:rfqs', []);
    rfqs.unshift({ id:procurementId('rfq'), ref:'RFQ-' + Date.now().toString().slice(-6), date:procurementToday(), title, closingDate:document.getElementById('rfqClosing').value, description:document.getElementById('rfqDescription').value.trim(), status:'Issued', createdBy:(App.session&&App.session.name)||'Procurement', createdAt:Date.now() });
    await DB.set('procurement:rfqs', rfqs);
    await logAction(`Created RFQ: ${title}`);
    closeModal(); renderProcurement();
  };
}

function procurementOpenQuoteModal(data, rfqId){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Add Quotation</h3><div class="sub">Capture supplier quote for comparison.</div></div><button class="modal-close" id="pqClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Supplier</label><select id="pqSupplier">${data.suppliers.map(s=>`<option value="${s.id}">${procurementEsc(s.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Amount</label><input type="number" min="0" step="0.01" id="pqAmount"></div>
        <div class="field"><label>Delivery days</label><input type="number" min="0" id="pqDelivery" value="7"></div>
        <div class="field"><label>Score</label><input type="number" min="0" max="100" id="pqScore" value="80"></div>
      </div>
      <div class="modal-actions"><button class="btn line sm" id="pqCancel">Cancel</button><button class="btn sm" id="pqSave" ${data.suppliers.length?'':'disabled'}>Save Quote</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('pqClose').onclick = closeModal;
  document.getElementById('pqCancel').onclick = closeModal;
  document.getElementById('pqSave').onclick = async ()=>{
    const amount = procurementNum(document.getElementById('pqAmount').value);
    if(amount <= 0){ alert('Enter quote amount.'); return; }
    const supplierId = document.getElementById('pqSupplier').value;
    const supplier = data.suppliers.find(s=>s.id===supplierId);
    const quotations = await DB.get('procurement:quotations', []);
    quotations.push({ id:procurementId('quo'), rfqId, supplierId, supplierName:supplier?supplier.name:'', amount, deliveryDays:procurementNum(document.getElementById('pqDelivery').value), score:procurementNum(document.getElementById('pqScore').value), date:procurementToday() });
    await DB.set('procurement:quotations', quotations);
    closeModal(); renderProcurement();
  };
}

function procurementOpenPoModal(data, reqId){
  const req = data.requisitions.find(r=>r.id===reqId);
  document.getElementById('modalCard').className = 'modal wide';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>New Purchase Order</h3><div class="sub">Create a supplier commitment from an approved requisition or directly.</div></div><button class="modal-close" id="ppoClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Title</label><input id="ppoTitle" value="${procurementEsc(req?req.title:'')}"></div>
        <div class="field"><label>Supplier</label><select id="ppoSupplier">${data.suppliers.map(s=>`<option value="${s.id}">${procurementEsc(s.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Delivery date</label><input type="date" id="ppoDelivery"></div>
        <div class="field"><label>Department</label><input id="ppoDepartment" value="${procurementEsc(req?req.department:'Administration')}"></div>
      </div>
      <div class="procurement-item-head"><span>Item</span><span>Qty</span><span>Unit Cost</span></div>
      <div id="ppoItems">${procurementItemRowsHtml(req?req.items:null)}</div>
      <button class="btn line sm" id="ppoAddItem" style="margin-top:8px;">Add Item</button>
      <div id="ppoError" class="procurement-error" style="display:none;"></div>
      <div class="modal-actions"><button class="btn line sm" id="ppoCancel">Cancel</button><button class="btn sm" id="ppoSave" ${data.suppliers.length?'':'disabled'}>Submit PO</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('ppoClose').onclick = closeModal;
  document.getElementById('ppoCancel').onclick = closeModal;
  document.getElementById('ppoAddItem').onclick = ()=> document.getElementById('ppoItems').insertAdjacentHTML('beforeend', procurementItemRowsHtml([{description:'', qty:1, unitCost:0}]));
  document.getElementById('ppoSave').onclick = async ()=>{
    const title = document.getElementById('ppoTitle').value.trim();
    const items = procurementCollectItems();
    if(!title || !items.length){ const e=document.getElementById('ppoError'); e.textContent='Enter PO title and at least one item.'; e.style.display='block'; return; }
    const purchaseOrders = await DB.get('procurement:purchaseOrders', []);
    purchaseOrders.unshift({ id:procurementId('po'), ref:'PO-' + Date.now().toString().slice(-6), reqId:req?req.id:null, date:procurementToday(), title, supplierId:document.getElementById('ppoSupplier').value, deliveryDate:document.getElementById('ppoDelivery').value, department:document.getElementById('ppoDepartment').value.trim(), items, status:'Pending Approval', createdBy:(App.session&&App.session.name)||'Procurement', createdAt:Date.now() });
    await DB.set('procurement:purchaseOrders', purchaseOrders);
    await logAction(`Created purchase order: ${title}`);
    closeModal(); renderProcurement();
  };
}

function procurementOpenGrnModal(data, poId){
  const openPos = data.purchaseOrders.filter(p=>['Approved','Issued','Part Received'].includes(p.status));
  const selected = poId || (openPos[0] && openPos[0].id) || '';
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Goods Received Note</h3><div class="sub">Receive goods and optionally post supplier bill to Finance.</div></div><button class="modal-close" id="pgrnClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field" style="grid-column:1/-1;"><label>Purchase order</label><select id="pgrnPo">${openPos.map(p=>`<option value="${p.id}" ${p.id===selected?'selected':''}>${procurementEsc(p.ref)} - ${procurementEsc(p.title)} - ${procurementMoney(procurementPoTotal(p))}</option>`).join('')}</select></div>
        <div class="field"><label>Received value</label><input type="number" min="0" step="0.01" id="pgrnTotal"></div>
        <div class="field"><label>Supplier invoice no.</label><input id="pgrnInvoice" value="SUP-${Date.now().toString().slice(-6)}"></div>
        <div class="field"><label>Post finance bill</label><select id="pgrnPostBill"><option value="yes">Yes</option><option value="no">No</option></select></div>
        <div class="field"><label>Notes</label><input id="pgrnNotes"></div>
      </div>
      <div id="pgrnError" class="procurement-error" style="display:none;"></div>
      <div class="modal-actions"><button class="btn line sm" id="pgrnCancel">Cancel</button><button class="btn sm" id="pgrnSave" ${openPos.length?'':'disabled'}>Receive</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('pgrnClose').onclick = closeModal;
  document.getElementById('pgrnCancel').onclick = closeModal;
  document.getElementById('pgrnSave').onclick = async ()=>{
    const po = data.purchaseOrders.find(p=>p.id===document.getElementById('pgrnPo').value);
    const total = procurementNum(document.getElementById('pgrnTotal').value);
    if(!po || total<=0){ const e=document.getElementById('pgrnError'); e.textContent='Choose a PO and enter received value.'; e.style.display='block'; return; }
    const supplierName = procurementSupplierName(data, po.supplierId);
    let financeBillId = null;
    if(document.getElementById('pgrnPostBill').value === 'yes'){
      financeBillId = await procurementPostFinanceBill(po, supplierName, total, document.getElementById('pgrnInvoice').value.trim());
    }
    const goodsReceipts = await DB.get('procurement:goodsReceipts', []);
    goodsReceipts.unshift({ id:procurementId('grn'), ref:'GRN-' + Date.now().toString().slice(-6), poId:po.id, date:procurementToday(), supplierId:po.supplierId, supplierName, total, supplierInvoiceNo:document.getElementById('pgrnInvoice').value.trim(), notes:document.getElementById('pgrnNotes').value.trim(), financeBillId, receivedBy:(App.session&&App.session.name)||'Stores', createdAt:Date.now() });
    await DB.set('procurement:goodsReceipts', goodsReceipts);
    const purchaseOrders = await DB.get('procurement:purchaseOrders', []);
    const savedPo = purchaseOrders.find(p=>p.id===po.id);
    if(savedPo){
      const previousReceived = data.goodsReceipts.filter(g=>g.poId===po.id).reduce((a,g)=>a+(Number(g.total)||0),0);
      const newReceived = previousReceived + total;
      savedPo.status = newReceived >= procurementPoTotal(savedPo) ? 'Received' : 'Part Received';
      await DB.set('procurement:purchaseOrders', purchaseOrders);
    }
    await logAction(`Received goods for ${po.ref}`);
    closeModal(); renderProcurement();
  };
}

async function procurementPostFinanceBill(po, supplierName, total, supplierInvoiceNo){
  const financeData = (typeof financeEnsureData === 'function') ? await financeEnsureData() : null;
  if(!financeData) return null;
  const expense = financeData.accounts.find(a=>a.type==='Expenses' && new RegExp((po.title||'').split(' ')[0] || 'Teaching','i').test(a.name)) ||
    financeData.accounts.find(a=>a.id==='acc_teaching_expense') ||
    financeData.accounts.find(a=>a.type==='Expenses');
  const bills = await DB.get('finance:bills', []);
  const bill = { id:procurementId('fbill'), ref:supplierInvoiceNo || ('BILL-' + Date.now().toString().slice(-6)), supplierId:po.supplierId, supplierName, date:procurementToday(), dueDate:po.deliveryDate || procurementToday(), total, paid:0, status:'Outstanding', memo:`Procurement GRN for ${po.ref}`, expenseAccountId:expense ? expense.id : 'acc_teaching_expense', createdAt:Date.now() };
  bills.unshift(bill);
  await DB.set('finance:bills', bills);
  if(typeof financeSaveJournal === 'function'){
    await financeSaveJournal({ id:financeId('jrn'), ref:bill.ref, date:bill.date, memo:`Supplier bill from procurement ${po.ref}`, source:'Procurement', status:'Posted', lines:[
      { accountId:bill.expenseAccountId, desc:bill.memo, debit:total, credit:0 },
      { accountId:financeData.settings.payableAccountId, desc:`Payable to ${supplierName}`, debit:0, credit:total }
    ]});
  }
  return bill.id;
}

async function procurementSetApproval(data, token, approved){
  const parts = token.split(':');
  const type = parts[0], id = parts[1];
  if(type === 'Requisition'){
    const requisitions = await DB.get('procurement:requisitions', []);
    const req = requisitions.find(r=>r.id===id);
    if(req){ req.status = approved ? 'Approved' : 'Rejected'; req.approvedBy = (App.session&&App.session.name)||''; req.approvedAt = Date.now(); }
    await DB.set('procurement:requisitions', requisitions);
  } else {
    const purchaseOrders = await DB.get('procurement:purchaseOrders', []);
    const po = purchaseOrders.find(p=>p.id===id);
    if(po){ po.status = approved ? 'Approved' : 'Rejected'; po.approvedBy = (App.session&&App.session.name)||''; po.approvedAt = Date.now(); }
    await DB.set('procurement:purchaseOrders', purchaseOrders);
  }
  await logAction(`${approved?'Approved':'Rejected'} ${type.toLowerCase()} ${id}`);
  renderProcurement();
}
