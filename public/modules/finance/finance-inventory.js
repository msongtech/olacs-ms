function computeDepreciationToDate(asset){
  const purchase = new Date(asset.purchaseDate);
  const now = new Date();
  if(isNaN(purchase.getTime())) return 0;
  const yearsElapsed = Math.max(0, (now - purchase) / (365.25*24*3600*1000));
  const depreciableBase = Math.max(0, (+asset.cost||0) - (+asset.salvageValue||0));
  const annualDep = asset.usefulLifeYears>0 ? depreciableBase/asset.usefulLifeYears : 0;
  return Calc.round1(Math.min(depreciableBase, annualDep*yearsElapsed));
}

async function renderFinInventory(body, F, canEdit){
  App.finInvTab = App.finInvTab || 'stock';
  const stock = await DB.get('inventoryStock', []);
  const assets = await DB.get('fixedAssets', []);
  const SUB_TABS = [{k:'stock', l:'Stock Register'}, {k:'assets', l:'Fixed Assets'}];
  body.innerHTML = `
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">${SUB_TABS.map(t=>`<button class="btn ${App.finInvTab===t.k?'gold':'line'} sm" data-fininvsub="${t.k}">${t.l}</button>`).join('')}</div>
    <div id="finInvSubBody"></div>
  `;
  document.querySelectorAll('[data-fininvsub]').forEach(btn=> btn.onclick = ()=>{ App.finInvTab = btn.dataset.fininvsub; renderFinInventory(body, F, canEdit); });
  const sub = document.getElementById('finInvSubBody');
  if(App.finInvTab==='stock') renderStockTab(sub, stock, canEdit);
  else renderAssetsTab(sub, assets, canEdit);
}

function renderStockTab(body, stock, canEdit){
  body.innerHTML = `
    <div class="page-head"><div><h2 style="margin:0;">Stock Register</h2></div>${canEdit?`<div class="head-actions"><button class="btn sm" id="stockAddItemBtn">+ New stock item</button></div>`:''}</div>
    <div class="panel"><div class="table-wrap"><table><thead><tr><th class="left">Item</th><th>SKU/Barcode</th><th class="left">Category</th><th>Qty</th><th>Unit Cost (K)</th><th>Value (K)</th><th>Min Level</th><th></th></tr></thead>
      <tbody>${stock.map((it,i)=>{ const low = it.qty <= it.minLevel;
        return `<tr style="${low?'background:#FBE7E7;':''}"><td class="left">${it.name}</td><td class="num">${it.sku||'—'}</td><td class="left">${it.category||'—'}</td>
        <td class="num">${it.qty}${low?' <span class="badge grade-dash" style="font-size:9px;">Reorder</span>':''}</td><td class="num">${it.unitCost.toLocaleString()}</td><td class="num">${(it.qty*it.unitCost).toLocaleString()}</td><td class="num">${it.minLevel}</td>
        <td>${canEdit? `<button class="edit-col-btn" data-stockin="${i}">Stock In</button> <button class="edit-col-btn" data-stockout="${i}">Stock Out</button>`:''}</td></tr>`; }).join('') || `<tr><td colspan="8" style="text-align:center;padding:16px;color:var(--ink-soft);">No stock items yet.</td></tr>`}</tbody>
    </table></div></div>`;
  if(canEdit) document.getElementById('stockAddItemBtn').onclick = ()=> openStockItemModal(stock);
  document.querySelectorAll('[data-stockin]').forEach(btn=> btn.addEventListener('click', ()=> openStockMoveModal(stock, +btn.dataset.stockin, 'in')));
  document.querySelectorAll('[data-stockout]').forEach(btn=> btn.addEventListener('click', ()=> openStockMoveModal(stock, +btn.dataset.stockout, 'out')));
}
function openStockItemModal(stock){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>New stock item</h3></div><button class="modal-close" id="siClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Item name</label><input type="text" id="siName"></div>
        <div class="field"><label>SKU / Barcode</label><input type="text" id="siSku"></div>
        <div class="field"><label>Category</label><input type="text" id="siCategory"></div>
        <div class="field"><label>Minimum stock level</label><input type="number" id="siMin" value="5"></div>
      </div>
      <div class="modal-actions"><button class="btn line sm" id="siCancel">Cancel</button><button class="btn sm" id="siSave">Create</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('siClose').onclick = closeModal; document.getElementById('siCancel').onclick = closeModal;
  document.getElementById('siSave').onclick = async ()=>{
    const name = document.getElementById('siName').value.trim(); if(!name) return;
    stock.push({ id: uid(), name, sku: document.getElementById('siSku').value.trim(), category: document.getElementById('siCategory').value.trim(), qty:0, unitCost:0, minLevel: +document.getElementById('siMin').value||0 });
    await DB.set('inventoryStock', stock);
    closeModal(); renderFinance();
  };
}
function openStockMoveModal(stock, idx, direction){
  const item = stock[idx];
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>${direction==='in'?'Stock In':'Stock Out'}</h3><div class="sub">${item.name} &middot; currently ${item.qty} in stock</div></div><button class="modal-close" id="smClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Quantity</label><input type="number" id="smQty" value="1"></div>
        ${direction==='in'? `<div class="field"><label>Unit cost (K)</label><input type="number" id="smCost"></div>
          <div class="field"><label>Paid via</label><select id="smMethod">${PAYMENT_METHODS.map(m=>`<option>${m}</option>`).join('')}</select></div>` : ''}
      </div>
      <div class="modal-actions"><button class="btn line sm" id="smCancel">Cancel</button><button class="btn sm" id="smSave">Confirm</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('smClose').onclick = closeModal; document.getElementById('smCancel').onclick = closeModal;
  document.getElementById('smSave').onclick = async ()=>{
    const qty = +document.getElementById('smQty').value;
    if(!qty || qty<=0){ alert('Enter a valid quantity.'); return; }
    if(direction==='out' && qty > item.qty){ alert('Cannot stock out more than what\u2019s currently on hand.'); return; }
    const date = new Date().toISOString().slice(0,10);
    if(direction==='in'){
      const cost = +document.getElementById('smCost').value || 0;
      const totalValue = item.qty*item.unitCost + qty*cost;
      const newQty = item.qty + qty;
      item.unitCost = newQty>0 ? Calc.round1(totalValue/newQty) : 0;
      item.qty = newQty;
      const method = document.getElementById('smMethod').value;
      const bankAccounts = await DB.get('bankAccounts', []);
      const assetCode = accountAssetCodeForMethod(method, null, bankAccounts);
      await postJournalEntry(App.currentTermId, { date, description:`Stock in — ${item.name} (x${qty})`, lines:[{account:'1200', debit: qty*cost, credit:0},{account: assetCode, debit:0, credit: qty*cost}], createdBy: App.session.name, source:'inventory' });
    } else {
      const valueOut = Calc.round1(qty*item.unitCost);
      item.qty -= qty;
      const accounts = await getChartOfAccounts();
      const teachingMaterialsCode = accountCodeByName(accounts, 'Teaching Materials') || '1200';
      await postJournalEntry(App.currentTermId, { date, description:`Stock out — ${item.name} (x${qty})`, lines:[{account: teachingMaterialsCode, debit: valueOut, credit:0},{account:'1200', debit:0, credit: valueOut}], createdBy: App.session.name, source:'inventory' });
    }
    await DB.set('inventoryStock', stock);
    await logAction(`Stock ${direction} — ${item.name} x${qty}`);
    closeModal(); renderFinance();
  };
}

function renderAssetsTab(body, assets, canEdit){
  body.innerHTML = `
    <div class="page-head"><div><h2 style="margin:0;">Fixed Asset Register</h2></div>
      ${canEdit?`<div class="head-actions"><button class="btn line sm" id="runDepBtn">Run depreciation</button><button class="btn sm" id="assetAddBtn">+ New asset</button></div>`:''}</div>
    <div class="panel"><div class="table-wrap"><table><thead><tr><th class="left">Asset</th><th class="left">Category</th><th>Cost (K)</th><th>Acc. Depreciation (K)</th><th>Net Book Value (K)</th><th class="left">Assigned to</th><th>Status</th><th></th></tr></thead>
      <tbody>${assets.map((a,i)=>{ const nbv = Calc.round1((+a.cost) - (+a.accumulatedDepreciationPosted||0));
        return `<tr><td class="left">${a.name}</td><td class="left">${a.category}</td><td class="num">${(+a.cost).toLocaleString()}</td><td class="num">${(+a.accumulatedDepreciationPosted||0).toLocaleString()}</td><td class="num">${nbv.toLocaleString()}</td><td class="left">${a.assignedTo||'—'}</td>
        <td><span class="badge grade-${a.status==='Disposed'?'dash':'A'}">${a.status}</span></td>
        <td>${canEdit && a.status!=='Disposed'? `<button class="del-col-btn" data-dispose="${i}">Dispose</button>`:''}</td></tr>`; }).join('') || `<tr><td colspan="8" style="text-align:center;padding:16px;color:var(--ink-soft);">No assets registered yet.</td></tr>`}</tbody>
    </table></div></div>`;
  if(!canEdit) return;
  document.getElementById('assetAddBtn').onclick = ()=> openAssetModal(assets);
  document.getElementById('runDepBtn').onclick = async ()=>{
    const accounts = await getChartOfAccounts();
    let posted = 0;
    for(const a of assets.filter(a=>a.status!=='Disposed')){
      const toDate = computeDepreciationToDate(a);
      const delta = Calc.round1(toDate - (+a.accumulatedDepreciationPosted||0));
      if(delta > 0){
        await postJournalEntry(App.currentTermId, { date: new Date().toISOString().slice(0,10), description:`Depreciation — ${a.name}`, lines:[{account: accountCodeByName(accounts,'Depreciation')||'1310', debit: delta, credit:0},{account:'1310', debit:0, credit: delta}], createdBy: App.session.name, source:'depreciation' });
        a.accumulatedDepreciationPosted = toDate;
        posted++;
      }
    }
    await DB.set('fixedAssets', assets);
    await logAction(`Ran depreciation — posted for ${posted} asset(s)`);
    alert(`Depreciation posted for ${posted} asset(s).`);
    renderFinance();
  };
  document.querySelectorAll('[data-dispose]').forEach(btn=> btn.addEventListener('click', ()=> openDisposeAssetModal(assets, +btn.dataset.dispose)));
}
function openAssetModal(assets){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>New asset</h3></div><button class="modal-close" id="asClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Asset name</label><input type="text" id="asName"></div>
        <div class="field"><label>Category</label><input type="text" id="asCategory" placeholder="e.g. Furniture, ICT Equipment"></div>
        <div class="field"><label>Purchase date</label><input type="date" id="asDate" value="${new Date().toISOString().slice(0,10)}"></div>
        <div class="field"><label>Cost (K)</label><input type="number" id="asCost"></div>
        <div class="field"><label>Useful life (years)</label><input type="number" id="asLife" value="5"></div>
        <div class="field"><label>Salvage value (K)</label><input type="number" id="asSalvage" value="0"></div>
        <div class="field"><label>Assigned to / location</label><input type="text" id="asAssigned"></div>
        <div class="field"><label>Paid via</label><select id="asMethod">${PAYMENT_METHODS.map(m=>`<option>${m}</option>`).join('')}</select></div>
      </div>
      <div class="modal-actions"><button class="btn line sm" id="asCancel">Cancel</button><button class="btn sm" id="asSave">Register &amp; post purchase</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('asClose').onclick = closeModal; document.getElementById('asCancel').onclick = closeModal;
  document.getElementById('asSave').onclick = async ()=>{
    const name = document.getElementById('asName').value.trim(); const cost = +document.getElementById('asCost').value;
    if(!name || !cost){ alert('Enter a name and cost.'); return; }
    const asset = { id: uid(), name, category: document.getElementById('asCategory').value.trim(), purchaseDate: document.getElementById('asDate').value, cost, usefulLifeYears: +document.getElementById('asLife').value||5, salvageValue: +document.getElementById('asSalvage').value||0, assignedTo: document.getElementById('asAssigned').value.trim(), accumulatedDepreciationPosted:0, status:'Active' };
    assets.push(asset);
    await DB.set('fixedAssets', assets);
    const method = document.getElementById('asMethod').value;
    const bankAccounts = await DB.get('bankAccounts', []);
    const assetCode = accountAssetCodeForMethod(method, null, bankAccounts);
    await postJournalEntry(App.currentTermId, { date: asset.purchaseDate, description:`Asset purchase — ${name}`, lines:[{account:'1300', debit: cost, credit:0},{account: assetCode, debit:0, credit: cost}], createdBy: App.session.name, source:'asset-purchase' });
    await logAction(`Registered asset ${name} (K ${cost})`);
    closeModal(); renderFinance();
  };
}
function openDisposeAssetModal(assets, idx){
  const asset = assets[idx];
  const nbv = Calc.round1((+asset.cost) - (+asset.accumulatedDepreciationPosted||0));
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Dispose asset</h3><div class="sub">${asset.name} &middot; Net book value: K ${nbv.toLocaleString()}</div></div><button class="modal-close" id="doClose">&times;</button></div>
    <div class="modal-body">
      <div class="field"><label>Disposal proceeds (K) &mdash; 0 if scrapped/no sale</label><input type="number" id="doProceeds" value="0"></div>
      <div class="modal-actions"><button class="btn line sm" id="doCancel">Cancel</button><button class="btn sm" id="doSave">Confirm disposal</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('doClose').onclick = closeModal; document.getElementById('doCancel').onclick = closeModal;
  document.getElementById('doSave').onclick = async ()=>{
    const proceeds = +document.getElementById('doProceeds').value || 0;
    const gainLoss = Calc.round1(proceeds - nbv);
    const accounts = await getChartOfAccounts();
    const otherCode = accountCodeByName(accounts, 'Other');
    const lines = [
      {account:'1310', debit: +asset.accumulatedDepreciationPosted||0, credit:0},
      {account:'1300', debit:0, credit: +asset.cost}
    ];
    if(proceeds>0) lines.push({account:'1000', debit:proceeds, credit:0});
    if(gainLoss>0) lines.push({account: otherCode, debit:0, credit: gainLoss});
    else if(gainLoss<0) lines.push({account: otherCode, debit: -gainLoss, credit:0});
    try{
      await postJournalEntry(App.currentTermId, { date: new Date().toISOString().slice(0,10), description:`Disposal — ${asset.name}`, lines, createdBy: App.session.name, source:'asset-disposal' });
    }catch(err){ alert(err.message); return; }
    asset.status = 'Disposed';
    await DB.set('fixedAssets', assets);
    await logAction(`Disposed asset ${asset.name} (proceeds K ${proceeds})`);
    closeModal(); renderFinance();
  };
}
