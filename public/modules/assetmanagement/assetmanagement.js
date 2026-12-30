const ASSET_TABS = [
  { key:'dashboard', label:'Dashboard' },
  { key:'register', label:'Asset Register' },
  { key:'depreciation', label:'Depreciation' },
  { key:'maintenance', label:'Maintenance' },
  { key:'transfers', label:'Transfers' },
  { key:'disposals', label:'Disposal' },
  { key:'insurance', label:'Insurance' },
  { key:'reports', label:'Reports' }
];
const ASSET_CATEGORIES = ['Buildings','Furniture','ICT Equipment','Vehicles','Teaching Equipment','Kitchen Equipment','Library Assets','Other'];
const ASSET_METHODS = ['Straight Line','Reducing Balance'];
const ASSET_STATUSES = ['Active','Under Maintenance','Transferred','Disposed'];

function assetId(prefix){ return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,7); }
function assetToday(){ return new Date().toISOString().slice(0,10); }
function assetMoney(n){ return 'ZMW ' + (Number(n)||0).toLocaleString('en-ZM', {minimumFractionDigits:2, maximumFractionDigits:2}); }
function assetNum(v){ return Math.max(0, Number(v)||0); }
function assetEsc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

async function assetEnsureData(){
  let assets = await DB.get('assets:register', null);
  if(!assets){
    assets = [];
    await DB.set('assets:register', assets);
  }
  let maintenance = await DB.get('assets:maintenance', null);
  if(!maintenance){
    maintenance = [];
    await DB.set('assets:maintenance', maintenance);
  }
  let transfers = await DB.get('assets:transfers', null);
  if(!transfers){
    transfers = [];
    await DB.set('assets:transfers', transfers);
  }
  let disposals = await DB.get('assets:disposals', null);
  if(!disposals){
    disposals = [];
    await DB.set('assets:disposals', disposals);
  }
  let depreciationRuns = await DB.get('assets:depreciationRuns', null);
  if(!depreciationRuns){
    depreciationRuns = [];
    await DB.set('assets:depreciationRuns', depreciationRuns);
  }
  return { assets, maintenance, transfers, disposals, depreciationRuns };
}

function assetAgeMonths(asset){
  if(!asset.purchaseDate) return 0;
  const start = new Date(asset.purchaseDate + 'T00:00:00');
  const end = new Date(assetToday() + 'T00:00:00');
  if(isNaN(start.getTime())) return 0;
  return Math.max(0, (end.getFullYear()-start.getFullYear())*12 + (end.getMonth()-start.getMonth()));
}
function assetAnnualDepreciation(asset){
  const cost = Number(asset.cost)||0;
  const salvage = Number(asset.salvageValue)||0;
  const life = Math.max(1, Number(asset.usefulLifeYears)||1);
  if(asset.depreciationMethod === 'Reducing Balance') return Math.max(0, assetBookValue(asset) * (1/life));
  return Math.max(0, (cost - salvage) / life);
}
function assetAccumulatedDepreciation(asset){
  const cost = Number(asset.cost)||0;
  const salvage = Number(asset.salvageValue)||0;
  const months = assetAgeMonths(asset);
  const lifeMonths = Math.max(1, (Number(asset.usefulLifeYears)||1) * 12);
  if(asset.status === 'Disposed') return Math.min(cost - salvage, Number(asset.accumulatedDepreciation)||0);
  if(asset.depreciationMethod === 'Reducing Balance'){
    const years = months / 12;
    const rate = 1 / Math.max(1, Number(asset.usefulLifeYears)||1);
    const book = cost * Math.pow(1-rate, years);
    return Math.max(0, Math.min(cost - salvage, cost - Math.max(book, salvage)));
  }
  return Math.max(0, Math.min(cost - salvage, ((cost - salvage) / lifeMonths) * months));
}
function assetBookValue(asset){
  return Math.max(Number(asset.salvageValue)||0, (Number(asset.cost)||0) - assetAccumulatedDepreciation(asset));
}
function assetMonthlyDepreciation(asset){
  return Math.max(0, assetAnnualDepreciation(asset) / 12);
}
function assetStatusBadge(status){
  const cls = status === 'Active' ? 'grade-A' : status === 'Disposed' ? 'grade-C' : status === 'Under Maintenance' ? 'grade-Bplus' : 'grade-dash';
  return `<span class="badge ${cls}">${assetEsc(status)}</span>`;
}
function assetReportRows(data){
  return data.assets.map(a=>[
    a.assetNo,
    a.name,
    a.category,
    a.location,
    a.custodian,
    a.status,
    assetMoney(a.cost),
    assetMoney(assetAccumulatedDepreciation(a)),
    assetMoney(assetBookValue(a)),
    a.barcode
  ]);
}
function assetReportHtml(data){
  const headers = ['Asset No.','Asset','Category','Location','Custodian','Status','Cost','Accum. Dep.','Book Value','Barcode'];
  const rows = assetReportRows(data);
  return `<h1>Asset Register Report</h1><div class="meta">${SETTINGS.schoolName} - ${fmtDate(assetToday())}</div>
    <table><thead><tr>${headers.map((h,i)=>`<th class="${i===1||i===2||i===3?'left':''}">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r=>`<tr>${r.map((c,i)=>`<td class="${i===1||i===2||i===3?'left':''}">${assetEsc(c)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${headers.length}">No assets registered.</td></tr>`}</tbody></table>`;
}
function assetPrint(data){ Export.printSection(assetReportHtml(data), 'Asset Register Report', 'landscape'); }
function assetExportExcel(data){ Export.toExcel(['Asset No.','Asset','Category','Location','Custodian','Status','Cost','Accum. Dep.','Book Value','Barcode'], assetReportRows(data), 'asset_register.xlsx', 'Assets'); }
function assetExportPdf(data){ Export.toPDF('Asset Register Report', ['Asset No.','Asset','Category','Location','Custodian','Status','Cost','Accum. Dep.','Book Value','Barcode'], assetReportRows(data), 'asset_register.pdf'); }

async function renderAssetManagement(){
  const main = document.getElementById('mainArea');
  main.innerHTML = `<div style="text-align:center;padding:40px;color:var(--ink-soft);">Loading asset register&hellip;</div>`;
  const data = await assetEnsureData();
  App.assetTab = App.assetTab || 'dashboard';
  main.innerHTML = `
    <div class="page-head asset-head">
      <div><h1>Asset Management</h1><div class="meta">Phase 3 Enterprise fixed asset lifecycle &middot; ${currentTermName()}</div></div>
      <div class="head-actions">
        <button class="btn line sm" id="assetPrintBtn">Print</button>
        <button class="btn line sm" id="assetReportsBtn">Reports</button>
        <button class="btn line sm" id="assetExportBtn">Export</button>
        <button class="btn sm" id="assetNewBtn">New Asset</button>
      </div>
    </div>
    <div class="asset-tabs">
      ${ASSET_TABS.map(t=>`<button class="asset-tab ${App.assetTab===t.key?'active':''}" data-asset-tab="${t.key}">${t.label}</button>`).join('')}
    </div>
    <div id="assetBody"></div>
  `;
  document.querySelectorAll('[data-asset-tab]').forEach(btn=> btn.onclick = async ()=>{
    App.assetTab = btn.dataset.assetTab;
    await renderAssetManagement();
  });
  document.getElementById('assetPrintBtn').onclick = ()=> assetPrint(data);
  document.getElementById('assetReportsBtn').onclick = async ()=>{ App.assetTab = 'reports'; await renderAssetManagement(); };
  document.getElementById('assetExportBtn').onclick = ()=> assetExportExcel(data);
  document.getElementById('assetNewBtn').onclick = ()=> assetOpenAssetModal(data);
  assetRenderTab(data);
}

function assetRenderTab(data){
  const body = document.getElementById('assetBody');
  if(App.assetTab === 'register') return assetRenderRegister(body, data);
  if(App.assetTab === 'depreciation') return assetRenderDepreciation(body, data);
  if(App.assetTab === 'maintenance') return assetRenderMaintenance(body, data);
  if(App.assetTab === 'transfers') return assetRenderTransfers(body, data);
  if(App.assetTab === 'disposals') return assetRenderDisposals(body, data);
  if(App.assetTab === 'insurance') return assetRenderInsurance(body, data);
  if(App.assetTab === 'reports') return assetRenderReports(body, data);
  return assetRenderDashboard(body, data);
}

function assetRenderDashboard(body, data){
  const active = data.assets.filter(a=>a.status!=='Disposed');
  const cost = active.reduce((a,x)=>a+(Number(x.cost)||0),0);
  const dep = active.reduce((a,x)=>a+assetAccumulatedDepreciation(x),0);
  const book = active.reduce((a,x)=>a+assetBookValue(x),0);
  const insured = active.filter(a=>a.insurer && a.policyNo).length;
  body.innerHTML = `
    <div class="stat-grid asset-stat-grid">
      <div class="stat-card asset-kpi"><div class="label">Active Assets</div><div class="value">${active.length}</div></div>
      <div class="stat-card asset-kpi"><div class="label">Asset Cost</div><div class="value">${assetMoney(cost)}</div></div>
      <div class="stat-card asset-kpi"><div class="label">Accumulated Depreciation</div><div class="value">${assetMoney(dep)}</div></div>
      <div class="stat-card asset-kpi"><div class="label">Book Value</div><div class="value">${assetMoney(book)}</div></div>
      <div class="stat-card asset-kpi"><div class="label">Insured Assets</div><div class="value">${insured}</div></div>
    </div>
    <div class="charts-row">
      <div class="panel"><h2>Asset Register by Category</h2><div class="panel-sub">Cost and count by asset category.</div><div class="chart-box"><canvas id="assetCategoryChart"></canvas></div></div>
      <div class="panel"><h2>Lifecycle Actions</h2><div class="panel-sub">Quick entry points for fixed asset control.</div>
        <div class="asset-action-grid">
          <button class="btn line sm" id="assetDashNew">Register Asset</button>
          <button class="btn line sm" id="assetDashMaint">Maintenance</button>
          <button class="btn line sm" id="assetDashTransfer">Transfer</button>
          <button class="btn line sm" id="assetDashDep">Depreciation Run</button>
        </div>
      </div>
    </div>
  `;
  assetDrawCategoryChart(data);
  document.getElementById('assetDashNew').onclick = ()=> assetOpenAssetModal(data);
  document.getElementById('assetDashMaint').onclick = ()=> assetOpenMaintenanceModal(data);
  document.getElementById('assetDashTransfer').onclick = ()=> assetOpenTransferModal(data);
  document.getElementById('assetDashDep').onclick = ()=> assetOpenDepreciationRunModal(data);
}

function assetDrawCategoryChart(data){
  const canvas = document.getElementById('assetCategoryChart');
  if(!canvas || !window.Chart) return;
  const labels = ASSET_CATEGORIES;
  const totals = labels.map(c=> data.assets.filter(a=>a.category===c && a.status!=='Disposed').reduce((s,a)=>s+(Number(a.cost)||0),0));
  new Chart(canvas, {
    type:'bar',
    data:{ labels, datasets:[{ data:totals, backgroundColor:'#4A6FA5', borderRadius:6, maxBarThickness:32 }] },
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true,grid:{color:'#EEE3D0'}},x:{grid:{display:false},ticks:{font:{size:10}}}}}
  });
}

function assetRenderRegister(body, data){
  body.innerHTML = `
    <div class="panel">
      <div class="asset-panel-head"><div><h2>Asset Register</h2><div class="panel-sub">Fixed assets, barcodes, location, custodian, valuation, and lifecycle status.</div></div><button class="btn sm" id="assetRegisterAdd">New Asset</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th class="left">Asset No.</th><th class="left">Asset</th><th>Category</th><th>Location</th><th>Custodian</th><th>Cost</th><th>Book Value</th><th>Status</th><th>Barcode</th></tr></thead>
        <tbody>${data.assets.map(a=>`<tr>
          <td class="left num">${assetEsc(a.assetNo)}</td><td class="left name-cell">${assetEsc(a.name)}</td><td>${assetEsc(a.category)}</td><td>${assetEsc(a.location)}</td><td>${assetEsc(a.custodian)}</td><td class="num">${assetMoney(a.cost)}</td><td class="num">${assetMoney(assetBookValue(a))}</td><td>${assetStatusBadge(a.status)}</td><td class="num">${assetEsc(a.barcode)}</td>
        </tr>`).join('') || `<tr><td colspan="9">No assets registered yet.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
  document.getElementById('assetRegisterAdd').onclick = ()=> assetOpenAssetModal(data);
}

function assetRenderDepreciation(body, data){
  body.innerHTML = `
    <div class="panel">
      <div class="asset-panel-head"><div><h2>Depreciation</h2><div class="panel-sub">Straight-line and reducing-balance depreciation with finance journal posting.</div></div><button class="btn sm" id="assetDepRunBtn">Run Depreciation</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th class="left">Asset</th><th>Method</th><th>Useful Life</th><th>Cost</th><th>Monthly Dep.</th><th>Accum. Dep.</th><th>Book Value</th></tr></thead>
        <tbody>${data.assets.filter(a=>a.status!=='Disposed').map(a=>`<tr><td class="left name-cell">${assetEsc(a.assetNo)} - ${assetEsc(a.name)}</td><td>${assetEsc(a.depreciationMethod)}</td><td>${Number(a.usefulLifeYears)||0} yrs</td><td class="num">${assetMoney(a.cost)}</td><td class="num">${assetMoney(assetMonthlyDepreciation(a))}</td><td class="num">${assetMoney(assetAccumulatedDepreciation(a))}</td><td class="num">${assetMoney(assetBookValue(a))}</td></tr>`).join('') || `<tr><td colspan="7">No depreciable assets.</td></tr>`}</tbody>
      </table></div>
    </div>
    <div class="panel">
      <h2>Depreciation Runs</h2>
      <div class="table-wrap"><table><thead><tr><th>Date</th><th>Period</th><th>Amount</th><th>Journal</th><th class="left">Posted By</th></tr></thead>
      <tbody>${data.depreciationRuns.map(r=>`<tr><td>${fmtDate(r.date)}</td><td>${assetEsc(r.period)}</td><td class="num">${assetMoney(r.amount)}</td><td>${r.financeJournalId?'Posted':'Not posted'}</td><td class="left">${assetEsc(r.postedBy)}</td></tr>`).join('') || `<tr><td colspan="5">No depreciation runs posted yet.</td></tr>`}</tbody></table></div>
    </div>
  `;
  document.getElementById('assetDepRunBtn').onclick = ()=> assetOpenDepreciationRunModal(data);
}

function assetRenderMaintenance(body, data){
  body.innerHTML = `
    <div class="panel">
      <div class="asset-panel-head"><div><h2>Maintenance History</h2><div class="panel-sub">Repairs, service schedule, costs, and vendor notes.</div></div><button class="btn sm" id="assetMaintAdd">Log Maintenance</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Date</th><th class="left">Asset</th><th>Type</th><th>Vendor</th><th>Cost</th><th>Next Service</th><th class="left">Notes</th></tr></thead>
        <tbody>${data.maintenance.map(m=>`<tr><td>${fmtDate(m.date)}</td><td class="left name-cell">${assetEsc(assetName(data,m.assetId))}</td><td>${assetEsc(m.type)}</td><td>${assetEsc(m.vendor)}</td><td class="num">${assetMoney(m.cost)}</td><td>${fmtDate(m.nextServiceDate)}</td><td class="left">${assetEsc(m.notes)}</td></tr>`).join('') || `<tr><td colspan="7">No maintenance records yet.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
  document.getElementById('assetMaintAdd').onclick = ()=> assetOpenMaintenanceModal(data);
}

function assetRenderTransfers(body, data){
  body.innerHTML = `
    <div class="panel">
      <div class="asset-panel-head"><div><h2>Asset Transfers</h2><div class="panel-sub">Movement between locations, departments, and custodians.</div></div><button class="btn sm" id="assetTransferAdd">Transfer Asset</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Date</th><th class="left">Asset</th><th>From</th><th>To</th><th>New Custodian</th><th class="left">Reason</th></tr></thead>
        <tbody>${data.transfers.map(t=>`<tr><td>${fmtDate(t.date)}</td><td class="left name-cell">${assetEsc(assetName(data,t.assetId))}</td><td>${assetEsc(t.fromLocation)}</td><td>${assetEsc(t.toLocation)}</td><td>${assetEsc(t.toCustodian)}</td><td class="left">${assetEsc(t.reason)}</td></tr>`).join('') || `<tr><td colspan="6">No transfers recorded yet.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
  document.getElementById('assetTransferAdd').onclick = ()=> assetOpenTransferModal(data);
}

function assetRenderDisposals(body, data){
  body.innerHTML = `
    <div class="panel">
      <div class="asset-panel-head"><div><h2>Asset Disposal</h2><div class="panel-sub">Disposal approvals, sale proceeds, write-offs, and valuation at disposal.</div></div><button class="btn sm" id="assetDisposeAdd">Dispose Asset</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Date</th><th class="left">Asset</th><th>Book Value</th><th>Proceeds</th><th>Gain / Loss</th><th>Method</th><th class="left">Approved By</th></tr></thead>
        <tbody>${data.disposals.map(d=>`<tr><td>${fmtDate(d.date)}</td><td class="left name-cell">${assetEsc(assetName(data,d.assetId))}</td><td class="num">${assetMoney(d.bookValue)}</td><td class="num">${assetMoney(d.proceeds)}</td><td class="num">${assetMoney((Number(d.proceeds)||0)-(Number(d.bookValue)||0))}</td><td>${assetEsc(d.method)}</td><td class="left">${assetEsc(d.approvedBy)}</td></tr>`).join('') || `<tr><td colspan="7">No disposals recorded yet.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
  document.getElementById('assetDisposeAdd').onclick = ()=> assetOpenDisposalModal(data);
}

function assetRenderInsurance(body, data){
  body.innerHTML = `
    <div class="panel">
      <h2>Insurance & Valuation</h2><div class="panel-sub">Policy details, insured value, expiry dates, and replacement value tracking.</div>
      <div class="table-wrap"><table>
        <thead><tr><th class="left">Asset</th><th>Insurer</th><th>Policy No.</th><th>Insured Value</th><th>Expiry</th><th>Replacement Value</th></tr></thead>
        <tbody>${data.assets.map(a=>`<tr><td class="left name-cell">${assetEsc(a.assetNo)} - ${assetEsc(a.name)}</td><td>${assetEsc(a.insurer||'')}</td><td>${assetEsc(a.policyNo||'')}</td><td class="num">${assetMoney(a.insuredValue)}</td><td>${fmtDate(a.insuranceExpiry)}</td><td class="num">${assetMoney(a.replacementValue)}</td></tr>`).join('') || `<tr><td colspan="6">No assets registered yet.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
}

function assetRenderReports(body, data){
  body.innerHTML = `
    <div class="panel">
      <div class="asset-panel-head"><div><h2>Asset Reports</h2><div class="panel-sub">Asset register, valuation, depreciation, insurance, maintenance, and disposal reports.</div></div>
        <div class="head-actions"><button class="btn line sm" id="assetReportPrint">Print</button><button class="btn line sm" id="assetReportPdf">PDF</button><button class="btn sm" id="assetReportExcel">Export</button></div>
      </div>
      <div class="table-wrap">${assetReportHtml(data).replace(/^<h1>.*?<\/div>/,'')}</div>
    </div>
    <div class="panel">
      <h2>Barcode Labels</h2><div class="panel-sub">Printable labels for physical asset tagging.</div>
      <div class="asset-label-grid">${data.assets.map(a=>`<div class="asset-label"><b>${assetEsc(a.assetNo)}</b><span>${assetEsc(a.name)}</span><code>${assetEsc(a.barcode)}</code></div>`).join('') || '<div class="empty-note">No barcode labels yet.</div>'}</div>
    </div>
  `;
  document.getElementById('assetReportPrint').onclick = ()=> assetPrint(data);
  document.getElementById('assetReportPdf').onclick = ()=> assetExportPdf(data);
  document.getElementById('assetReportExcel').onclick = ()=> assetExportExcel(data);
}

function assetName(data, assetId){
  const a = data.assets.find(x=>x.id===assetId);
  return a ? `${a.assetNo} - ${a.name}` : '';
}
function assetOptions(data){
  return data.assets.filter(a=>a.status!=='Disposed').map(a=>`<option value="${a.id}">${assetEsc(a.assetNo)} - ${assetEsc(a.name)}</option>`).join('');
}

function assetOpenAssetModal(data){
  document.getElementById('modalCard').className = 'modal wide';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Register Asset</h3><div class="sub">Create a fixed asset record with valuation, barcode, and insurance details.</div></div><button class="modal-close" id="aaClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Asset name</label><input id="aaName"></div>
        <div class="field"><label>Category</label><select id="aaCategory">${ASSET_CATEGORIES.map(c=>`<option>${c}</option>`).join('')}</select></div>
        <div class="field"><label>Purchase date</label><input type="date" id="aaPurchaseDate" value="${assetToday()}"></div>
        <div class="field"><label>Cost</label><input type="number" min="0" step="0.01" id="aaCost"></div>
        <div class="field"><label>Salvage value</label><input type="number" min="0" step="0.01" id="aaSalvage" value="0"></div>
        <div class="field"><label>Useful life years</label><input type="number" min="1" id="aaLife" value="5"></div>
        <div class="field"><label>Depreciation method</label><select id="aaMethod">${ASSET_METHODS.map(m=>`<option>${m}</option>`).join('')}</select></div>
        <div class="field"><label>Location</label><input id="aaLocation" value="Administration"></div>
        <div class="field"><label>Custodian</label><input id="aaCustodian"></div>
        <div class="field"><label>Serial number</label><input id="aaSerial"></div>
        <div class="field"><label>Insurer</label><input id="aaInsurer"></div>
        <div class="field"><label>Policy no.</label><input id="aaPolicy"></div>
        <div class="field"><label>Insured value</label><input type="number" min="0" step="0.01" id="aaInsured"></div>
        <div class="field"><label>Insurance expiry</label><input type="date" id="aaExpiry"></div>
        <div class="field"><label>Replacement value</label><input type="number" min="0" step="0.01" id="aaReplacement"></div>
      </div>
      <div id="aaError" class="asset-error" style="display:none;"></div>
      <div class="modal-actions"><button class="btn line sm" id="aaCancel">Cancel</button><button class="btn sm" id="aaSave">Save Asset</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('aaClose').onclick = closeModal;
  document.getElementById('aaCancel').onclick = closeModal;
  document.getElementById('aaSave').onclick = async ()=>{
    const name = document.getElementById('aaName').value.trim();
    const cost = assetNum(document.getElementById('aaCost').value);
    if(!name || cost<=0){ const e=document.getElementById('aaError'); e.textContent='Enter asset name and cost.'; e.style.display='block'; return; }
    const assets = await DB.get('assets:register', []);
    const seq = String(assets.length + 1).padStart(4,'0');
    const assetNo = 'AST-' + seq;
    assets.push({
      id:assetId('asset'), assetNo, barcode:'BC-' + assetNo + '-' + Date.now().toString().slice(-5), name,
      category:document.getElementById('aaCategory').value, purchaseDate:document.getElementById('aaPurchaseDate').value,
      cost, salvageValue:assetNum(document.getElementById('aaSalvage').value), usefulLifeYears:assetNum(document.getElementById('aaLife').value)||1,
      depreciationMethod:document.getElementById('aaMethod').value, location:document.getElementById('aaLocation').value.trim(),
      custodian:document.getElementById('aaCustodian').value.trim(), serialNo:document.getElementById('aaSerial').value.trim(),
      insurer:document.getElementById('aaInsurer').value.trim(), policyNo:document.getElementById('aaPolicy').value.trim(),
      insuredValue:assetNum(document.getElementById('aaInsured').value), insuranceExpiry:document.getElementById('aaExpiry').value,
      replacementValue:assetNum(document.getElementById('aaReplacement').value), status:'Active', createdAt:Date.now()
    });
    await DB.set('assets:register', assets);
    await logAction(`Registered asset ${assetNo} - ${name}`);
    closeModal(); renderAssetManagement();
  };
}

function assetOpenMaintenanceModal(data){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Log Maintenance</h3><div class="sub">Record repair, service, cost, and next service date.</div></div><button class="modal-close" id="amClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field" style="grid-column:1/-1;"><label>Asset</label><select id="amAsset">${assetOptions(data)}</select></div>
        <div class="field"><label>Type</label><select id="amType"><option>Routine Service</option><option>Repair</option><option>Inspection</option><option>Upgrade</option></select></div>
        <div class="field"><label>Date</label><input type="date" id="amDate" value="${assetToday()}"></div>
        <div class="field"><label>Vendor</label><input id="amVendor"></div>
        <div class="field"><label>Cost</label><input type="number" min="0" step="0.01" id="amCost" value="0"></div>
        <div class="field"><label>Next service</label><input type="date" id="amNext"></div>
        <div class="field" style="grid-column:1/-1;"><label>Notes</label><input id="amNotes"></div>
      </div>
      <div class="modal-actions"><button class="btn line sm" id="amCancel">Cancel</button><button class="btn sm" id="amSave" ${data.assets.length?'':'disabled'}>Save</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('amClose').onclick = closeModal;
  document.getElementById('amCancel').onclick = closeModal;
  document.getElementById('amSave').onclick = async ()=>{
    const maintenance = await DB.get('assets:maintenance', []);
    maintenance.unshift({ id:assetId('maint'), assetId:document.getElementById('amAsset').value, type:document.getElementById('amType').value, date:document.getElementById('amDate').value, vendor:document.getElementById('amVendor').value.trim(), cost:assetNum(document.getElementById('amCost').value), nextServiceDate:document.getElementById('amNext').value, notes:document.getElementById('amNotes').value.trim(), createdAt:Date.now() });
    await DB.set('assets:maintenance', maintenance);
    closeModal(); renderAssetManagement();
  };
}

function assetOpenTransferModal(data){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Transfer Asset</h3><div class="sub">Move an asset to a new location or custodian.</div></div><button class="modal-close" id="atClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field" style="grid-column:1/-1;"><label>Asset</label><select id="atAsset">${assetOptions(data)}</select></div>
        <div class="field"><label>New location</label><input id="atLocation"></div>
        <div class="field"><label>New custodian</label><input id="atCustodian"></div>
        <div class="field" style="grid-column:1/-1;"><label>Reason</label><input id="atReason"></div>
      </div>
      <div class="modal-actions"><button class="btn line sm" id="atCancel">Cancel</button><button class="btn sm" id="atSave" ${data.assets.length?'':'disabled'}>Transfer</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('atClose').onclick = closeModal;
  document.getElementById('atCancel').onclick = closeModal;
  document.getElementById('atSave').onclick = async ()=>{
    const assetIdVal = document.getElementById('atAsset').value;
    const assets = await DB.get('assets:register', []);
    const asset = assets.find(a=>a.id===assetIdVal);
    if(!asset) return;
    const transfers = await DB.get('assets:transfers', []);
    transfers.unshift({ id:assetId('transfer'), assetId:asset.id, date:assetToday(), fromLocation:asset.location, toLocation:document.getElementById('atLocation').value.trim(), fromCustodian:asset.custodian, toCustodian:document.getElementById('atCustodian').value.trim(), reason:document.getElementById('atReason').value.trim(), createdAt:Date.now() });
    asset.location = document.getElementById('atLocation').value.trim() || asset.location;
    asset.custodian = document.getElementById('atCustodian').value.trim() || asset.custodian;
    asset.status = 'Transferred';
    await DB.set('assets:transfers', transfers);
    await DB.set('assets:register', assets);
    closeModal(); renderAssetManagement();
  };
}

function assetOpenDisposalModal(data){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Dispose Asset</h3><div class="sub">Record asset disposal, proceeds, and approval.</div></div><button class="modal-close" id="adClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field" style="grid-column:1/-1;"><label>Asset</label><select id="adAsset">${assetOptions(data)}</select></div>
        <div class="field"><label>Method</label><select id="adMethod"><option>Sold</option><option>Scrapped</option><option>Donated</option><option>Written Off</option></select></div>
        <div class="field"><label>Proceeds</label><input type="number" min="0" step="0.01" id="adProceeds" value="0"></div>
        <div class="field"><label>Approved by</label><input id="adApproved" value="${assetEsc((App.session&&App.session.name)||'')}"></div>
        <div class="field" style="grid-column:1/-1;"><label>Reason</label><input id="adReason"></div>
      </div>
      <div class="modal-actions"><button class="btn line sm" id="adCancel">Cancel</button><button class="btn sm" id="adSave" ${data.assets.length?'':'disabled'}>Dispose</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('adClose').onclick = closeModal;
  document.getElementById('adCancel').onclick = closeModal;
  document.getElementById('adSave').onclick = async ()=>{
    const assetIdVal = document.getElementById('adAsset').value;
    const assets = await DB.get('assets:register', []);
    const asset = assets.find(a=>a.id===assetIdVal);
    if(!asset) return;
    const bookValue = assetBookValue(asset);
    const disposals = await DB.get('assets:disposals', []);
    disposals.unshift({ id:assetId('dispose'), assetId:asset.id, date:assetToday(), method:document.getElementById('adMethod').value, proceeds:assetNum(document.getElementById('adProceeds').value), bookValue, approvedBy:document.getElementById('adApproved').value.trim(), reason:document.getElementById('adReason').value.trim(), createdAt:Date.now() });
    asset.status = 'Disposed';
    asset.disposedAt = Date.now();
    asset.accumulatedDepreciation = assetAccumulatedDepreciation(asset);
    await DB.set('assets:disposals', disposals);
    await DB.set('assets:register', assets);
    closeModal(); renderAssetManagement();
  };
}

function assetOpenDepreciationRunModal(data){
  const amount = data.assets.filter(a=>a.status!=='Disposed').reduce((sum,a)=>sum+assetMonthlyDepreciation(a),0);
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Run Depreciation</h3><div class="sub">Posts monthly depreciation to Finance if the Finance ERP is available.</div></div><button class="modal-close" id="adrClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Period</label><input id="adrPeriod" value="${assetToday().slice(0,7)}"></div>
        <div class="field"><label>Amount</label><input disabled value="${assetMoney(amount)}"></div>
      </div>
      <div class="empty-note">This run uses current asset register values. Disposed assets are excluded.</div>
      <div class="modal-actions"><button class="btn line sm" id="adrCancel">Cancel</button><button class="btn sm" id="adrSave" ${amount>0?'':'disabled'}>Post Run</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('adrClose').onclick = closeModal;
  document.getElementById('adrCancel').onclick = closeModal;
  document.getElementById('adrSave').onclick = async ()=>{
    let financeJournalId = null;
    if(typeof financeEnsureData === 'function' && typeof financeSaveJournal === 'function'){
      const financeData = await financeEnsureData();
      const expense = financeData.accounts.find(a=>a.id==='acc_depreciation_expense') || financeData.accounts.find(a=>a.type==='Expenses');
      const fixedAsset = financeData.accounts.find(a=>a.id==='acc_assets_fixed') || financeData.accounts.find(a=>a.type==='Assets');
      const journalId = assetId('jrn');
      await financeSaveJournal({ id:journalId, ref:'DEP-' + Date.now().toString().slice(-6), date:assetToday(), memo:`Asset depreciation ${document.getElementById('adrPeriod').value}`, source:'Asset Management', status:'Posted', lines:[
        { accountId:expense.id, desc:'Asset depreciation expense', debit:amount, credit:0 },
        { accountId:fixedAsset.id, desc:'Accumulated depreciation offset', debit:0, credit:amount }
      ]});
      financeJournalId = journalId;
    }
    const runs = await DB.get('assets:depreciationRuns', []);
    runs.unshift({ id:assetId('deprun'), date:assetToday(), period:document.getElementById('adrPeriod').value, amount, financeJournalId, postedBy:(App.session&&App.session.name)||'Assets', createdAt:Date.now() });
    await DB.set('assets:depreciationRuns', runs);
    closeModal(); renderAssetManagement();
  };
}
