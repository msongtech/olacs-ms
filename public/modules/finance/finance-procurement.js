async function renderFinProcurement(body, F, canEdit){
  App.finProcTab = App.finProcTab || 'suppliers';
  const suppliers = await DB.get('suppliers', []);
  const requisitions = await DB.get(`purchaseRequisitions:${App.currentTermId}`, []);
  const orders = await DB.get(`purchaseOrders:${App.currentTermId}`, []);
  const invoices = await DB.get(`supplierInvoices:${App.currentTermId}`, []);
  const SUB_TABS = [
    {k:'suppliers', l:'Suppliers'}, {k:'requisitions', l:'Requisitions'}, {k:'orders', l:'Purchase Orders'}, {k:'invoices', l:'Supplier Invoices & Payments'}
  ];
  body.innerHTML = `
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">${SUB_TABS.map(t=>`<button class="btn ${App.finProcTab===t.k?'gold':'line'} sm" data-finprocsub="${t.k}">${t.l}</button>`).join('')}</div>
    <div id="finProcSubBody"></div>
  `;
  document.querySelectorAll('[data-finprocsub]').forEach(btn=> btn.onclick = ()=>{ App.finProcTab = btn.dataset.finprocsub; renderFinProcurement(body, F, canEdit); });
  const sub = document.getElementById('finProcSubBody');
  if(App.finProcTab==='suppliers') renderSuppliersTab(sub, suppliers, canEdit);
  else if(App.finProcTab==='requisitions') renderRequisitionsTab(sub, requisitions, canEdit);
  else if(App.finProcTab==='orders') renderPurchaseOrdersTab(sub, orders, suppliers, requisitions, canEdit);
  else if(App.finProcTab==='invoices') renderSupplierInvoicesTab(sub, invoices, orders, suppliers, canEdit);
}

function renderSuppliersTab(body, suppliers, canEdit){
  body.innerHTML = `
    <div class="panel">
      <h2>Supplier Database</h2>
      <div class="table-wrap"><table><thead><tr><th class="left">Name</th><th class="left">Category</th><th>Phone</th><th class="left">Address</th><th></th></tr></thead>
        <tbody>${suppliers.map(s=>`<tr><td class="left">${s.name}</td><td class="left">${s.category||'—'}</td><td class="num">${s.phone||'—'}</td><td class="left">${s.address||'—'}</td>
          <td>${canEdit? `<button class="del-col-btn" data-delsupplier="${s.id}">Remove</button>`:''}</td></tr>`).join('') || `<tr><td colspan="5" style="text-align:center;padding:16px;color:var(--ink-soft);">No suppliers added yet.</td></tr>`}</tbody>
      </table></div>
      ${canEdit? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
        <input type="text" id="supName" placeholder="Supplier name" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;">
        <input type="text" id="supCategory" placeholder="Category e.g. Stationery" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;">
        <input type="text" id="supPhone" placeholder="Phone" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;">
        <input type="text" id="supAddress" placeholder="Address" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;">
        <button class="btn sm" id="supAddBtn">+ Add supplier</button>
      </div>` : ''}
    </div>`;
  if(!canEdit) return;
  document.getElementById('supAddBtn').onclick = async ()=>{
    const name = document.getElementById('supName').value.trim(); if(!name) return;
    suppliers.push({ id: uid(), name, category: document.getElementById('supCategory').value.trim(), phone: document.getElementById('supPhone').value.trim(), address: document.getElementById('supAddress').value.trim() });
    await DB.set('suppliers', suppliers);
    await logAction(`Added supplier ${name}`);
    renderFinance();
  };
  document.querySelectorAll('[data-delsupplier]').forEach(btn=> btn.addEventListener('click', async ()=>{
    const updated = suppliers.filter(s=>s.id!==btn.dataset.delsupplier);
    await DB.set('suppliers', updated);
    renderFinance();
  }));
}

function renderRequisitionsTab(body, requisitions, canEdit){
  body.innerHTML = `
    <div class="page-head"><div><h2 style="margin:0;">Purchase Requisitions</h2></div>${canEdit?`<div class="head-actions"><button class="btn sm" id="reqAddBtn">+ New requisition</button></div>`:''}</div>
    <div class="panel"><div class="table-wrap"><table><thead><tr><th class="left">Item</th><th>Qty</th><th>Est. Cost (K)</th><th class="left">Requested by</th><th>Status</th><th></th></tr></thead>
      <tbody>${requisitions.map((r,i)=>`<tr><td class="left">${r.item}</td><td class="num">${r.qty}</td><td class="num">${(+r.estCost).toLocaleString()}</td><td class="left">${r.requestedBy}</td>
        <td><span class="badge grade-${r.status==='Approved'?'A':r.status==='Rejected'?'dash':'Bplus'}">${r.status}</span></td>
        <td>${canEdit && r.status==='Pending'? `<button class="edit-col-btn" data-approve="${i}">Approve</button> <button class="del-col-btn" data-reject="${i}">Reject</button>`:''}</td></tr>`).join('') || `<tr><td colspan="6" style="text-align:center;padding:16px;color:var(--ink-soft);">No requisitions yet.</td></tr>`}</tbody>
    </table></div></div>`;
  if(canEdit) document.getElementById('reqAddBtn').onclick = ()=> openRequisitionModal(requisitions);
  document.querySelectorAll('[data-approve]').forEach(btn=> btn.addEventListener('click', async ()=>{ requisitions[+btn.dataset.approve].status='Approved'; await DB.set(`purchaseRequisitions:${App.currentTermId}`, requisitions); renderFinance(); }));
  document.querySelectorAll('[data-reject]').forEach(btn=> btn.addEventListener('click', async ()=>{ requisitions[+btn.dataset.reject].status='Rejected'; await DB.set(`purchaseRequisitions:${App.currentTermId}`, requisitions); renderFinance(); }));
}
function openRequisitionModal(requisitions){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>New requisition</h3></div><button class="modal-close" id="reqClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Item / description</label><input type="text" id="reqItem"></div>
        <div class="field"><label>Quantity</label><input type="number" id="reqQty" value="1"></div>
        <div class="field"><label>Estimated cost (K)</label><input type="number" id="reqCost"></div>
      </div>
      <div class="modal-actions"><button class="btn line sm" id="reqCancel">Cancel</button><button class="btn sm" id="reqSave">Submit for approval</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('reqClose').onclick = closeModal; document.getElementById('reqCancel').onclick = closeModal;
  document.getElementById('reqSave').onclick = async ()=>{
    const item = document.getElementById('reqItem').value.trim(); if(!item) return;
    requisitions.push({ id: uid(), item, qty: +document.getElementById('reqQty').value||1, estCost: +document.getElementById('reqCost').value||0, requestedBy: App.session.name, status:'Pending', date: new Date().toISOString().slice(0,10) });
    await DB.set(`purchaseRequisitions:${App.currentTermId}`, requisitions);
    await logAction(`Submitted requisition: ${item}`);
    closeModal(); renderFinance();
  };
}

function renderPurchaseOrdersTab(body, orders, suppliers, requisitions, canEdit){
  body.innerHTML = `
    <div class="page-head"><div><h2 style="margin:0;">Purchase Orders</h2></div>${canEdit?`<div class="head-actions"><button class="btn sm" id="poAddBtn">+ New purchase order</button></div>`:''}</div>
    <div class="panel"><div class="table-wrap"><table><thead><tr><th class="left">PO No.</th><th class="left">Supplier</th><th class="left">Description</th><th>Amount (K)</th><th>Status</th><th></th></tr></thead>
      <tbody>${orders.map((o,i)=>`<tr><td class="left">${o.poNo}</td><td class="left">${o.supplierName}</td><td class="left">${o.description}</td><td class="num">${(+o.amount).toLocaleString()}</td>
        <td><span class="badge grade-${o.status==='Received'?'A':o.status==='Ordered'?'Bplus':'dash'}">${o.status}</span></td>
        <td>${canEdit && o.status!=='Received'? `<button class="edit-col-btn" data-advancepo="${i}">${o.status==='Draft'?'Mark Ordered':'Mark Received (GRN)'}</button>`:''}</td></tr>`).join('') || `<tr><td colspan="6" style="text-align:center;padding:16px;color:var(--ink-soft);">No purchase orders yet.</td></tr>`}</tbody>
    </table></div></div>`;
  if(canEdit) document.getElementById('poAddBtn').onclick = ()=> openPurchaseOrderModal(orders, suppliers);
  document.querySelectorAll('[data-advancepo]').forEach(btn=> btn.addEventListener('click', async ()=>{
    const o = orders[+btn.dataset.advancepo];
    o.status = o.status==='Draft' ? 'Ordered' : 'Received';
    await DB.set(`purchaseOrders:${App.currentTermId}`, orders);
    await logAction(`${o.poNo} marked ${o.status}`);
    renderFinance();
  }));
}
function openPurchaseOrderModal(orders, suppliers){
  if(!suppliers.length){ alert('Add a supplier first, under the Suppliers tab.'); return; }
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>New purchase order</h3></div><button class="modal-close" id="poClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Supplier</label><select id="poSupplier">${suppliers.map(s=>`<option value="${s.id}">${s.name}</option>`).join('')}</select></div>
        <div class="field"><label>Amount (K)</label><input type="number" id="poAmount"></div>
      </div>
      <div class="field" style="margin:14px 0;"><label>Description / items</label><input type="text" id="poDesc"></div>
      <div class="modal-actions"><button class="btn line sm" id="poCancel">Cancel</button><button class="btn sm" id="poSave">Create</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('poClose').onclick = closeModal; document.getElementById('poCancel').onclick = closeModal;
  document.getElementById('poSave').onclick = async ()=>{
    const amount = +document.getElementById('poAmount').value; const desc = document.getElementById('poDesc').value.trim();
    if(!amount || !desc){ alert('Enter an amount and description.'); return; }
    const supplier = suppliers.find(s=>s.id===document.getElementById('poSupplier').value);
    orders.push({ id: uid(), poNo: 'PO-'+(orders.length+1).toString().padStart(4,'0'), supplierId: supplier.id, supplierName: supplier.name, amount, description: desc, status:'Draft', date: new Date().toISOString().slice(0,10) });
    await DB.set(`purchaseOrders:${App.currentTermId}`, orders);
    await logAction(`Created purchase order for ${supplier.name} (K ${amount})`);
    closeModal(); renderFinance();
  };
}

function renderSupplierInvoicesTab(body, invoices, orders, suppliers, canEdit){
  body.innerHTML = `
    <div class="page-head"><div><h2 style="margin:0;">Supplier Invoices &amp; Payments</h2></div>${canEdit?`<div class="head-actions"><button class="btn sm" id="invAddBtn">+ Record supplier invoice</button></div>`:''}</div>
    <div class="panel"><div class="table-wrap"><table><thead><tr><th class="left">Supplier</th><th class="left">Description</th><th>Amount (K)</th><th>Due Date</th><th>Status</th><th></th></tr></thead>
      <tbody>${invoices.map((inv,i)=>`<tr><td class="left">${inv.supplierName}</td><td class="left">${inv.description}</td><td class="num">${(+inv.amount).toLocaleString()}</td><td class="num">${fmtDate(inv.dueDate)}</td>
        <td><span class="badge grade-${inv.status==='Paid'?'A':'dash'}">${inv.status}</span></td>
        <td>${canEdit && inv.status!=='Paid'? `<button class="edit-col-btn" data-payinv="${i}">Pay</button>`:''}</td></tr>`).join('') || `<tr><td colspan="6" style="text-align:center;padding:16px;color:var(--ink-soft);">No supplier invoices recorded yet.</td></tr>`}</tbody>
    </table></div></div>`;
  if(canEdit) document.getElementById('invAddBtn').onclick = ()=> openSupplierInvoiceModal(invoices, orders, suppliers);
  document.querySelectorAll('[data-payinv]').forEach(btn=> btn.addEventListener('click', ()=> openPaySupplierInvoiceModal(invoices, +btn.dataset.payinv)));
}
function openSupplierInvoiceModal(invoices, orders, suppliers){
  if(!suppliers.length){ alert('Add a supplier first, under the Suppliers tab.'); return; }
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Record supplier invoice</h3><div class="sub">Posts to Accounts Payable immediately.</div></div><button class="modal-close" id="invClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Supplier</label><select id="invSupplier">${suppliers.map(s=>`<option value="${s.id}">${s.name}</option>`).join('')}</select></div>
        <div class="field"><label>Expense category</label><select id="invCategory">${EXPENSE_CATEGORIES.map(c=>`<option>${c}</option>`).join('')}</select></div>
        <div class="field"><label>Amount (K)</label><input type="number" id="invAmount"></div>
        <div class="field"><label>Due date</label><input type="date" id="invDue" value="${new Date().toISOString().slice(0,10)}"></div>
      </div>
      <div class="field" style="margin:14px 0;"><label>Description</label><input type="text" id="invDesc"></div>
      <div class="modal-actions"><button class="btn line sm" id="invCancel">Cancel</button><button class="btn sm" id="invSave">Record invoice</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('invClose').onclick = closeModal; document.getElementById('invCancel').onclick = closeModal;
  document.getElementById('invSave').onclick = async ()=>{
    const amount = +document.getElementById('invAmount').value; const desc = document.getElementById('invDesc').value.trim();
    if(!amount || !desc){ alert('Enter an amount and description.'); return; }
    const supplier = suppliers.find(s=>s.id===document.getElementById('invSupplier').value);
    const category = document.getElementById('invCategory').value;
    const dueDate = document.getElementById('invDue').value;
    const invoice = { id: uid(), supplierId: supplier.id, supplierName: supplier.name, category, amount, description: desc, dueDate, status:'Unpaid', date: new Date().toISOString().slice(0,10) };
    invoices.push(invoice);
    await DB.set(`supplierInvoices:${App.currentTermId}`, invoices);
    const accounts = await getChartOfAccounts();
    const categoryCode = accountCodeByName(accounts, category) || accountCodeByName(accounts, 'Supplier Payments');
    await postJournalEntry(App.currentTermId, {
      date: invoice.date, description: `Supplier invoice — ${supplier.name}: ${desc}`,
      lines: [{account: categoryCode, debit: amount, credit: 0}, {account: '2000', debit: 0, credit: amount}],
      createdBy: App.session.name, source: 'procurement'
    });
    await logAction(`Recorded supplier invoice from ${supplier.name} (K ${amount})`);
    closeModal(); renderFinance();
  };
}
function openPaySupplierInvoiceModal(invoices, idx){
  const inv = invoices[idx];
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Pay supplier invoice</h3><div class="sub">${inv.supplierName} &middot; K ${(+inv.amount).toLocaleString()}</div></div><button class="modal-close" id="payClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Payment method</label><select id="payMethod">${PAYMENT_METHODS.map(m=>`<option>${m}</option>`).join('')}</select></div>
        <div class="field"><label>Date</label><input type="date" id="payDate" value="${new Date().toISOString().slice(0,10)}"></div>
      </div>
      <div class="modal-actions"><button class="btn line sm" id="payCancel">Cancel</button><button class="btn sm" id="paySave">Confirm payment</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('payClose').onclick = closeModal; document.getElementById('payCancel').onclick = closeModal;
  document.getElementById('paySave').onclick = async ()=>{
    const method = document.getElementById('payMethod').value, date = document.getElementById('payDate').value;
    const bankAccounts = await DB.get('bankAccounts', []);
    const assetCode = accountAssetCodeForMethod(method, null, bankAccounts);
    await postJournalEntry(App.currentTermId, {
      date, description: `Payment to ${inv.supplierName} — ${inv.description}`,
      lines: [{account:'2000', debit: +inv.amount, credit: 0}, {account: assetCode, debit: 0, credit: +inv.amount}],
      createdBy: App.session.name, source: 'procurement-payment'
    });
    inv.status = 'Paid'; inv.paidDate = date; inv.paidMethod = method;
    await DB.set(`supplierInvoices:${App.currentTermId}`, invoices);
    await logAction(`Paid supplier invoice: ${inv.supplierName} (K ${inv.amount})`);
    closeModal(); renderFinance();
  };
}
