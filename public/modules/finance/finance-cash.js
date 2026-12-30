async function renderFinCash(body, F, canEdit){
  App.finCashTab = App.finCashTab || 'accounts';
  const bankAccounts = await DB.get('bankAccounts', []);
  const accounts = await getChartOfAccounts();
  const entries = await getPostedEntries(App.currentTermId);
  const SUB_TABS = [
    {k:'accounts', l:'Bank Accounts'}, {k:'cashbook', l:'Cash Book'}, {k:'bankbook', l:'Bank Book'},
    {k:'pettycash', l:'Petty Cash Book'}, {k:'reconciliation', l:'Bank Reconciliation'}
  ];
  body.innerHTML = `
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">${SUB_TABS.map(t=>`<button class="btn ${App.finCashTab===t.k?'gold':'line'} sm" data-fincashsub="${t.k}">${t.l}</button>`).join('')}</div>
    <div id="finCashSubBody"></div>
  `;
  document.querySelectorAll('[data-fincashsub]').forEach(btn=> btn.onclick = ()=>{ App.finCashTab = btn.dataset.fincashsub; renderFinCash(body, F, canEdit); });
  const sub = document.getElementById('finCashSubBody');
  if(App.finCashTab==='accounts') renderBankAccountsTab(sub, bankAccounts, canEdit);
  else if(App.finCashTab==='cashbook') renderCashBookTab(sub, accounts, entries, '1000', 'Cash in Hand');
  else if(App.finCashTab==='pettycash') renderCashBookTab(sub, accounts, entries, '1100', 'Petty Cash');
  else if(App.finCashTab==='bankbook') renderBankBookTab(sub, bankAccounts, accounts, entries);
  else if(App.finCashTab==='reconciliation') renderReconciliationTab(sub, bankAccounts, accounts, entries, canEdit);
}

function renderBankAccountsTab(body, bankAccounts, canEdit){
  body.innerHTML = `
    <div class="panel">
      <h2>Bank Accounts</h2>
      <div class="panel-sub">Each bank account here creates its own General Ledger asset account automatically.</div>
      <div class="table-wrap"><table><thead><tr><th class="left">Bank</th><th class="left">Account Name</th><th>Account No.</th><th>GL Code</th><th></th></tr></thead>
        <tbody>${bankAccounts.map(b=>`<tr><td class="left">${b.bankName}</td><td class="left">${b.name}</td><td class="num">${b.accountNo||'—'}</td><td class="num">${b.glCode}</td>
          <td>${canEdit? `<button class="del-col-btn" data-delbank="${b.id}">Remove</button>`:''}</td></tr>`).join('') || `<tr><td colspan="5" style="text-align:center;padding:16px;color:var(--ink-soft);">No bank accounts added yet &mdash; payments made "By Bank" post to a single generic Bank Account until you add one here.</td></tr>`}</tbody>
      </table></div>
      ${canEdit? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
        <input type="text" id="baBankName" placeholder="Bank name, e.g. Zanaco" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;">
        <input type="text" id="baName" placeholder="Account name, e.g. Main Account" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;">
        <input type="text" id="baAccountNo" placeholder="Account number" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;">
        <button class="btn sm" id="baAddBtn">+ Add bank account</button>
      </div>` : ''}
    </div>`;
  if(!canEdit) return;
  document.getElementById('baAddBtn').onclick = async ()=>{
    const bankName = document.getElementById('baBankName').value.trim();
    const name = document.getElementById('baName').value.trim();
    if(!bankName || !name) { alert('Enter both a bank name and an account name.'); return; }
    const glCode = await addAccount(`Bank - ${bankName} (${name})`, 'Asset');
    bankAccounts.push({ id: uid(), bankName, name, accountNo: document.getElementById('baAccountNo').value.trim(), glCode });
    await DB.set('bankAccounts', bankAccounts);
    await logAction(`Added bank account: ${bankName} - ${name}`);
    renderFinance();
  };
  document.querySelectorAll('[data-delbank]').forEach(btn=> btn.addEventListener('click', async ()=>{
    if(!confirm('Remove this bank account? Its General Ledger account and history are kept, just no longer selectable for new payments.')) return;
    const updated = bankAccounts.filter(b=>b.id!==btn.dataset.delbank);
    await DB.set('bankAccounts', updated);
    renderFinance();
  }));
}

function renderCashBookTab(body, accounts, entries, code, label){
  const ledger = ledgerForAccount(entries, code);
  body.innerHTML = `
    <div class="panel">
      <h2>${label} Book</h2>
      <div class="table-wrap"><table><thead><tr><th class="left">Ref</th><th>Date</th><th class="left">Description</th><th>Receipts (Dr)</th><th>Payments (Cr)</th><th>Balance</th></tr></thead>
        <tbody>${ledger.lines.map(l=>`<tr><td class="left">${l.ref}</td><td class="num">${fmtDate(l.date)}</td><td class="left">${l.description}</td>
          <td class="num">${l.debit?('K '+l.debit.toLocaleString()):''}</td><td class="num">${l.credit?('K '+l.credit.toLocaleString()):''}</td><td class="num">K ${l.balance.toLocaleString()}</td></tr>`).join('') || `<tr><td colspan="6" style="text-align:center;padding:16px;color:var(--ink-soft);">No ${label.toLowerCase()} movements yet this term.</td></tr>`}</tbody>
        <tfoot><tr style="font-weight:700;background:#F3E9D3;"><td colspan="5" class="left">Closing balance</td><td class="num">K ${ledger.closingBalance.toLocaleString()}</td></tr></tfoot>
      </table></div>
    </div>`;
}

function renderBankBookTab(body, bankAccounts, accounts, entries){
  if(!bankAccounts.length){ renderCashBookTab(body, accounts, entries, '1010', 'Bank'); return; }
  const selected = App.finBankBookAccount && bankAccounts.some(b=>b.id===App.finBankBookAccount) ? App.finBankBookAccount : bankAccounts[0].id;
  const bank = bankAccounts.find(b=>b.id===selected);
  const ledger = ledgerForAccount(entries, bank.glCode);
  body.innerHTML = `
    <div class="panel">
      <h2>Bank Book</h2>
      <select id="bankBookSel" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;margin-bottom:14px;">
        ${bankAccounts.map(b=>`<option value="${b.id}" ${b.id===selected?'selected':''}>${b.bankName} - ${b.name}</option>`).join('')}
      </select>
      <div class="table-wrap"><table><thead><tr><th class="left">Ref</th><th>Date</th><th class="left">Description</th><th>Receipts (Dr)</th><th>Payments (Cr)</th><th>Balance</th></tr></thead>
        <tbody>${ledger.lines.map(l=>`<tr><td class="left">${l.ref}</td><td class="num">${fmtDate(l.date)}</td><td class="left">${l.description}</td>
          <td class="num">${l.debit?('K '+l.debit.toLocaleString()):''}</td><td class="num">${l.credit?('K '+l.credit.toLocaleString()):''}</td><td class="num">K ${l.balance.toLocaleString()}</td></tr>`).join('') || `<tr><td colspan="6" style="text-align:center;padding:16px;color:var(--ink-soft);">No movements yet this term.</td></tr>`}</tbody>
        <tfoot><tr style="font-weight:700;background:#F3E9D3;"><td colspan="5" class="left">Closing balance</td><td class="num">K ${ledger.closingBalance.toLocaleString()}</td></tr></tfoot>
      </table></div>
    </div>`;
  optionalChangeTarget('bankBookSel').onchange = (e)=>{ App.finBankBookAccount = e.target.value; renderFinance(); };
}

async function renderReconciliationTab(body, bankAccounts, accounts, entries, canEdit){
  if(!bankAccounts.length){ body.innerHTML = `<div class="empty-note">Add a bank account under Bank Accounts first.</div>`; return; }
  const selected = App.finReconAccount && bankAccounts.some(b=>b.id===App.finReconAccount) ? App.finReconAccount : bankAccounts[0].id;
  const bank = bankAccounts.find(b=>b.id===selected);
  const ledger = ledgerForAccount(entries, bank.glCode);
  const reconKey = `bankRecon:${App.currentTermId}:${bank.id}`;
  const recon = await DB.get(reconKey, { statementBalance: 0, cleared: {} });
  const outstanding = ledger.lines.filter(l=> !recon.cleared[l.ref+'::'+l.date+'::'+(l.debit||l.credit)]);
  const outstandingTotal = Calc.round1(outstanding.reduce((a,l)=>a+(l.debit-l.credit),0));
  const bookBalance = ledger.closingBalance;
  const reconciledBalance = Calc.round1(recon.statementBalance - outstandingTotal);
  body.innerHTML = `
    <div class="panel">
      <h2>Bank Reconciliation</h2>
      <div class="panel-sub">Enter your bank statement's closing balance, then tick every line that has actually cleared the bank. Whatever's left unticked is your outstanding cheques / deposits in transit.</div>
      <select id="reconAccountSel" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;margin-bottom:14px;">
        ${bankAccounts.map(b=>`<option value="${b.id}" ${b.id===selected?'selected':''}>${b.bankName} - ${b.name}</option>`).join('')}
      </select>
      <div class="stat-grid">
        <div class="stat-card"><div class="label">Book balance</div><div class="value">K ${bookBalance.toLocaleString()}</div></div>
        <div class="stat-card"><div class="label">Statement balance</div><div class="value">${canEdit?`<input type="number" id="reconStatementBal" value="${recon.statementBalance}" style="width:100%;font-size:16px;border:1px solid var(--line);border-radius:6px;padding:4px;">`:'K '+recon.statementBalance.toLocaleString()}</div></div>
        <div class="stat-card"><div class="label">Outstanding items</div><div class="value" style="font-size:16px;">K ${outstandingTotal.toLocaleString()}</div></div>
        <div class="stat-card"><div class="label">Difference</div><div class="value" style="font-size:16px;color:${Math.abs(reconciledBalance-bookBalance)<0.5?'var(--good)':'var(--bad)'};">K ${Calc.round1(reconciledBalance-bookBalance).toLocaleString()}</div></div>
      </div>
      <div class="table-wrap"><table><thead><tr><th>Cleared</th><th class="left">Ref</th><th>Date</th><th class="left">Description</th><th>Debit</th><th>Credit</th></tr></thead>
        <tbody>${ledger.lines.map(l=>{ const lineKey = l.ref+'::'+l.date+'::'+(l.debit||l.credit);
          return `<tr><td><input type="checkbox" class="reconCb" data-key="${lineKey}" ${recon.cleared[lineKey]?'checked':''} ${canEdit?'':'disabled'}></td>
          <td class="left">${l.ref}</td><td class="num">${fmtDate(l.date)}</td><td class="left">${l.description}</td>
          <td class="num">${l.debit?('K '+l.debit.toLocaleString()):''}</td><td class="num">${l.credit?('K '+l.credit.toLocaleString()):''}</td></tr>`;
        }).join('') || `<tr><td colspan="6" style="text-align:center;padding:16px;color:var(--ink-soft);">No movements yet this term.</td></tr>`}</tbody>
      </table></div>
      ${canEdit? `<button class="btn sm" id="reconSaveBtn" style="margin-top:12px;">Save reconciliation</button>`:''}
    </div>`;
  optionalChangeTarget('reconAccountSel').onchange = (e)=>{ App.finReconAccount = e.target.value; renderFinance(); };
  if(!canEdit) return;
  document.getElementById('reconSaveBtn').onclick = async ()=>{
    const cleared = {};
    document.querySelectorAll('.reconCb').forEach(cb=>{ if(cb.checked) cleared[cb.dataset.key] = true; });
    const statementBalance = +document.getElementById('reconStatementBal').value || 0;
    await DB.set(reconKey, { statementBalance, cleared });
    await logAction(`Updated bank reconciliation for ${bank.bankName} - ${bank.name}`);
    renderFinance();
  };
}
