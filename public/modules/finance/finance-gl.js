const INCOME_CATEGORIES = [
  'Tuition & Fees','Boarding Fees','Examination Fees','Uniform Sales','Book Sales','Transport Fees','Hostel Fees','Meal Fees',
  'Sports Fees','Computer Fees','Laboratory Fees','PTA Contributions','Donations','Government Grants','Church Support',
  'Fundraising','Projects','Investments','Miscellaneous Income'
];
const EXPENSE_CATEGORIES = [
  'Salaries','Wages','Utilities','Water Bills','Electricity Bills','Internet','Fuel','Transport','School Maintenance',
  'Building Projects','Furniture','ICT Equipment','Teaching Materials','Stationery','Cleaning Materials','Security',
  'Insurance','Bank Charges','Taxes','Loan Repayments','Supplier Payments','Depreciation','Fee Discounts & Waivers','Other'
];
const PAYMENT_METHODS = ['Cash','Bank','Mobile Money','POS','Online','Visa','Mastercard','Airtel Money','MTN MoMo'];

function defaultChartOfAccounts(){
  const accts = [
    {code:'1000', name:'Cash in Hand', type:'Asset'},
    {code:'1010', name:'Bank Account', type:'Asset'},
    {code:'1020', name:'Mobile Money Wallet', type:'Asset'},
    {code:'1100', name:'Petty Cash', type:'Asset'},
    {code:'1200', name:'Inventory', type:'Asset'},
    {code:'1300', name:'Fixed Assets', type:'Asset'},
    {code:'1310', name:'Accumulated Depreciation', type:'Asset', contra:true},
    {code:'2000', name:'Accounts Payable (Suppliers)', type:'Liability'},
    {code:'2100', name:'PAYE Payable', type:'Liability'},
    {code:'2110', name:'NAPSA Payable', type:'Liability'},
    {code:'2120', name:'NHIMA Payable', type:'Liability'},
    {code:'2200', name:'Salaries Payable', type:'Liability'},
    {code:'3000', name:'Opening Balance Equity', type:'Equity'},
  ];
  INCOME_CATEGORIES.forEach((c,i)=> accts.push({code:'40'+String(i).padStart(2,'0'), name:c, type:'Income'}));
  EXPENSE_CATEGORIES.forEach((c,i)=> accts.push({code:'50'+String(i).padStart(2,'0'), name:c, type:'Expense'}));
  return accts;
}

async function getChartOfAccounts(){
  let accts = await DB.get('chartOfAccounts', null);
  const defaults = defaultChartOfAccounts();
  if(!accts){
    accts = defaults;
    await DB.set('chartOfAccounts', accts);
  } else {
    let changed = false;
    function nextCodeFor(type){
      const prefix = {Asset:'1',Liability:'2',Equity:'3',Income:'4',Expense:'5'}[type] || '9';
      const existingCodes = accts.filter(a=>String(a.code || '').startsWith(prefix)).map(a=>+a.code).filter(Boolean);
      return String(Math.max(...existingCodes, +(prefix+'000')) + 1);
    }
    defaults.forEach(def=>{
      if(!accts.some(a=>a.name === def.name)){
        const account = Object.assign({}, def);
        if(accts.some(a=>a.code === account.code)) account.code = nextCodeFor(account.type);
        accts.push(account);
        changed = true;
      }
    });
    if(changed) await DB.set('chartOfAccounts', accts);
  }
  return accts;
}
async function addAccount(name, type){
  const accts = await getChartOfAccounts();
  const prefix = {Asset:'1',Liability:'2',Equity:'3',Income:'4',Expense:'5'}[type] || '9';
  const existingCodes = accts.filter(a=>a.code.startsWith(prefix)).map(a=>+a.code);
  const code = String(Math.max(...existingCodes, +(prefix+'000')) + 1);
  accts.push({code, name, type});
  await DB.set('chartOfAccounts', accts);
  return code;
}
function accountAssetCodeForMethod(method, bankAccountId, bankAccounts){
  if(method==='Cash') return '1000';
  if(method==='Mobile Money' || method==='Airtel Money' || method==='MTN MoMo') return '1020';
  if(method==='Bank' || method==='POS' || method==='Online' || method==='Visa' || method==='Mastercard'){
    if(bankAccountId){ const b = (bankAccounts||[]).find(x=>x.id===bankAccountId); if(b) return b.glCode; }
    return '1010';
  }
  return '1000';
}
function accountCodeByName(accounts, name){
  const a = accounts.find(x=>x.name===name);
  return a ? a.code : null;
}

async function postJournalEntry(termId, {date, description, lines, createdBy, source}){
  const totalDr = lines.reduce((a,l)=>a+(+l.debit||0),0);
  const totalCr = lines.reduce((a,l)=>a+(+l.credit||0),0);
  if(Math.round(totalDr*100) !== Math.round(totalCr*100)){
    throw new Error(`Journal entry doesn't balance: debits K${totalDr.toLocaleString()} vs credits K${totalCr.toLocaleString()}.`);
  }
  const key = `journalEntries:${termId}`;
  const entries = await DB.get(key, []);
  const entry = { id: uid(), ref: 'JE-'+(entries.length+1).toString().padStart(5,'0'), date, description, lines, createdBy, source: source||'manual', postedAt: new Date().toISOString() };
  entries.push(entry);
  await DB.set(key, entries);
  return entry;
}

async function getPostedEntries(termId){ return await DB.get(`journalEntries:${termId}`, []); }

/* General Ledger for one account: every line posted to it, running balance. */
function ledgerForAccount(entries, code){
  let running = 0;
  const lines = [];
  entries.forEach(e=>{
    e.lines.forEach(l=>{
      if(l.account===code){
        running += (+l.debit||0) - (+l.credit||0);
        lines.push({ date:e.date, ref:e.ref, description:e.description, debit:+l.debit||0, credit:+l.credit||0, balance: Calc.round1(running), entity:l.entity });
      }
    });
  });
  return { lines, closingBalance: Calc.round1(running) };
}

/* Trial Balance: for every account, sum of Dr and Cr across all posted entries this term. */
function trialBalance(entries, accounts){
  return accounts.map(a=>{
    let dr=0, cr=0;
    entries.forEach(e=> e.lines.forEach(l=>{ if(l.account===a.code){ dr += (+l.debit||0); cr += (+l.credit||0); } }));
    const net = dr-cr;
    return { code:a.code, name:a.name, type:a.type, debit: net>0? Calc.round1(net):0, credit: net<0? Calc.round1(-net):0, dr:Calc.round1(dr), cr:Calc.round1(cr) };
  }).filter(r=> r.dr!==0 || r.cr!==0);
}

/* Income Statement (cash-basis): Income accounts less Expense accounts, for the term. */
function incomeStatement(entries, accounts){
  const tb = trialBalance(entries, accounts);
  const income = tb.filter(r=>r.type==='Income').map(r=>({name:r.name, amount: Calc.round1(r.cr - r.dr)}));
  const expense = tb.filter(r=>r.type==='Expense').map(r=>({name:r.name, amount: Calc.round1(r.dr - r.cr)}));
  const totalIncome = Calc.round1(income.reduce((a,r)=>a+r.amount,0));
  const totalExpense = Calc.round1(expense.reduce((a,r)=>a+r.amount,0));
  return { income, expense, totalIncome, totalExpense, netSurplus: Calc.round1(totalIncome-totalExpense) };
}

/* Balance Sheet (cash-basis, simplified): Assets = Liabilities + Equity(incl. retained surplus). */
function balanceSheet(entries, accounts, netSurplus){
  const tb = trialBalance(entries, accounts);
  const assets = tb.filter(r=>r.type==='Asset').map(r=>({name:r.name, amount: Calc.round1(r.dr-r.cr)}));
  const liabilities = tb.filter(r=>r.type==='Liability').map(r=>({name:r.name, amount: Calc.round1(r.cr-r.dr)}));
  const equity = tb.filter(r=>r.type==='Equity').map(r=>({name:r.name, amount: Calc.round1(r.cr-r.dr)}));
  const totalAssets = Calc.round1(assets.reduce((a,r)=>a+r.amount,0));
  const totalLiabilities = Calc.round1(liabilities.reduce((a,r)=>a+r.amount,0));
  const totalEquityBase = Calc.round1(equity.reduce((a,r)=>a+r.amount,0));
  const totalEquity = Calc.round1(totalEquityBase + netSurplus);
  return { assets, liabilities, equity, totalAssets, totalLiabilities, totalEquity, netSurplus,
    balances: Math.abs(totalAssets - (totalLiabilities+totalEquity)) < 0.5 };
}

/* Simplified direct-method cash flow: net movement through the cash/bank/mobile-money/petty-cash accounts. */
function cashFlowStatement(entries, accounts){
  const cashCodes = accounts.filter(a=>['1000','1010','1020','1100'].includes(a.code) || (a.type==='Asset' && /^Bank -/.test(a.name))).map(a=>a.code);
  let inflow=0, outflow=0; const byCategory = {};
  entries.forEach(e=> e.lines.forEach(l=>{
    if(cashCodes.includes(l.account)){
      const net = (+l.debit||0) - (+l.credit||0);
      if(net>0) inflow += net; else outflow += -net;
      const label = e.description || 'Other';
      byCategory[label] = (byCategory[label]||0) + net;
    }
  }));
  return { inflow: Calc.round1(inflow), outflow: Calc.round1(outflow), net: Calc.round1(inflow-outflow), byCategory };
}

async function renderFinGL(body, F, canEdit){
  App.finGlTab = App.finGlTab || 'coa';
  const accounts = await getChartOfAccounts();
  const entries = await getPostedEntries(App.currentTermId);
  const SUB_TABS = [
    {k:'coa', l:'Chart of Accounts'}, {k:'journal', l:'Journal Entries'}, {k:'ledger', l:'General Ledger'},
    {k:'trial', l:'Trial Balance'}, {k:'statements', l:'Financial Statements'}
  ];
  body.innerHTML = `
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">${SUB_TABS.map(t=>`<button class="btn ${App.finGlTab===t.k?'gold':'line'} sm" data-finglsub="${t.k}">${t.l}</button>`).join('')}</div>
    <div id="finGlSubBody"></div>
  `;
  document.querySelectorAll('[data-finglsub]').forEach(btn=> btn.onclick = ()=>{ App.finGlTab = btn.dataset.finglsub; renderFinGL(body, F, canEdit); });
  const sub = document.getElementById('finGlSubBody');
  if(App.finGlTab==='coa') renderCoaTab(sub, accounts, canEdit);
  else if(App.finGlTab==='journal') renderJournalTab(sub, accounts, entries, canEdit);
  else if(App.finGlTab==='ledger') renderLedgerTab(sub, accounts, entries);
  else if(App.finGlTab==='trial') renderTrialBalanceTab(sub, accounts, entries);
  else if(App.finGlTab==='statements') renderStatementsTab(sub, accounts, entries);
}

function renderCoaTab(body, accounts, canEdit){
  const groups = ['Asset','Liability','Equity','Income','Expense'];
  body.innerHTML = `
    <div class="panel">
      <h2>Chart of Accounts</h2>
      <div class="panel-sub">Every posting in Finance uses one of these accounts. Income/Expense accounts mirror your fee and transaction categories automatically.</div>
      ${groups.map(g=>`
        <div class="panel-sub" style="margin-top:14px;font-weight:700;">${g} accounts</div>
        <div class="table-wrap"><table><thead><tr><th>Code</th><th class="left">Name</th><th></th></tr></thead>
          <tbody>${accounts.filter(a=>a.type===g).map(a=>`<tr><td class="num">${a.code}</td><td class="left">${a.name}${a.contra?' <span style="color:var(--ink-soft);font-size:10px;">(contra)</span>':''}</td><td></td></tr>`).join('')}</tbody>
        </table></div>`).join('')}
      ${canEdit? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;">
        <input type="text" id="coaName" placeholder="New account name" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;flex:1;min-width:200px;">
        <select id="coaType">${groups.map(g=>`<option>${g}</option>`).join('')}</select>
        <button class="btn sm" id="coaAddBtn">+ Add account</button>
      </div>` : ''}
    </div>`;
  if(!canEdit) return;
  document.getElementById('coaAddBtn').onclick = async ()=>{
    const name = document.getElementById('coaName').value.trim(); if(!name) return;
    await addAccount(name, document.getElementById('coaType').value);
    await logAction(`Added account "${name}" to Chart of Accounts`);
    renderFinance();
  };
}

function renderJournalTab(body, accounts, entries, canEdit){
  body.innerHTML = `
    <div class="page-head"><div><h2 style="margin:0;">Journal Entries &mdash; ${currentTermName()}</h2></div>
      ${canEdit? `<div class="head-actions"><button class="btn sm" id="jeAddBtn">+ New journal entry</button></div>`:''}</div>
    <div class="panel">
      <div class="table-wrap"><table><thead><tr><th class="left">Ref</th><th>Date</th><th class="left">Description</th><th>Debit</th><th>Credit</th><th class="left">Source</th></tr></thead>
        <tbody>${entries.slice().reverse().map(e=>{
          const totalDr = e.lines.reduce((a,l)=>a+(+l.debit||0),0);
          return `<tr><td class="left">${e.ref}</td><td class="num">${fmtDate(e.date)}</td><td class="left">${e.description}</td><td class="num">K ${totalDr.toLocaleString()}</td><td class="num">K ${totalDr.toLocaleString()}</td><td class="left" style="font-size:10.5px;">${e.source}</td></tr>`;
        }).join('') || `<tr><td colspan="6" style="text-align:center;padding:16px;color:var(--ink-soft);">No journal entries posted yet this term.</td></tr>`}</tbody>
      </table></div>
    </div>`;
  if(!canEdit) return;
  document.getElementById('jeAddBtn').onclick = ()=> openJournalEntryModal(accounts);
}

function openJournalEntryModal(accounts){
  let lineCount = 2;
  function lineRow(i){
    return `<div class="je-line" data-i="${i}" style="display:flex;gap:8px;margin-bottom:8px;">
      <select class="jeAccount" style="flex:2;padding:6px 8px;border:1px solid var(--line);border-radius:6px;">${accounts.map(a=>`<option value="${a.code}">${a.code} - ${a.name}</option>`).join('')}</select>
      <input type="number" class="jeDebit" placeholder="Debit" style="flex:1;padding:6px 8px;border:1px solid var(--line);border-radius:6px;">
      <input type="number" class="jeCredit" placeholder="Credit" style="flex:1;padding:6px 8px;border:1px solid var(--line);border-radius:6px;">
    </div>`;
  }
  document.getElementById('modalCard').className = 'modal wide';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>New journal entry</h3><div class="sub">Debits must equal credits before this can be posted.</div></div><button class="modal-close" id="jeClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Date</label><input type="date" id="jeDate" value="${new Date().toISOString().slice(0,10)}"></div>
        <div class="field"><label>Description</label><input type="text" id="jeDesc" placeholder="e.g. Opening balance for Cash in Hand"></div>
      </div>
      <div id="jeLines" style="margin-top:14px;">${lineRow(0)}${lineRow(1)}</div>
      <button type="button" class="btn line sm" id="jeAddLineBtn">+ Add line</button>
      <div id="jeBalanceCheck" style="margin-top:10px;font-size:12px;"></div>
      <div class="modal-actions">
        <button class="btn line sm" id="jeCancel">Cancel</button>
        <button class="btn sm" id="jePost">Post entry</button>
      </div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('jeClose').onclick = closeModal;
  document.getElementById('jeCancel').onclick = closeModal;
  document.getElementById('jeAddLineBtn').onclick = ()=>{ document.getElementById('jeLines').insertAdjacentHTML('beforeend', lineRow(lineCount++)); };
  document.getElementById('jePost').onclick = async ()=>{
    const lines = Array.from(document.querySelectorAll('.je-line')).map(row=>({
      account: row.querySelector('.jeAccount').value, debit: +row.querySelector('.jeDebit').value||0, credit: +row.querySelector('.jeCredit').value||0
    })).filter(l=> l.debit || l.credit);
    const desc = document.getElementById('jeDesc').value.trim();
    if(!desc){ alert('Enter a description.'); return; }
    if(lines.length<2){ alert('A journal entry needs at least two lines.'); return; }
    try{
      await postJournalEntry(App.currentTermId, { date: document.getElementById('jeDate').value, description: desc, lines, createdBy: App.session.name, source:'manual' });
      await logAction(`Posted journal entry: ${desc}`);
      closeModal(); renderFinance();
    }catch(err){ alert(err.message); }
  };
}

function renderLedgerTab(body, accounts, entries){
  const selected = App.finLedgerAccount || accounts[0].code;
  const ledger = ledgerForAccount(entries, selected);
  body.innerHTML = `
    <div class="panel">
      <h2>General Ledger</h2>
      <select id="glAccountSel" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;margin-bottom:14px;">
        ${accounts.map(a=>`<option value="${a.code}" ${a.code===selected?'selected':''}>${a.code} - ${a.name}</option>`).join('')}
      </select>
      <div class="table-wrap"><table><thead><tr><th class="left">Ref</th><th>Date</th><th class="left">Description</th><th>Debit</th><th>Credit</th><th>Balance</th></tr></thead>
        <tbody>${ledger.lines.map(l=>`<tr><td class="left">${l.ref}</td><td class="num">${fmtDate(l.date)}</td><td class="left">${l.description}</td>
          <td class="num">${l.debit?('K '+l.debit.toLocaleString()):''}</td><td class="num">${l.credit?('K '+l.credit.toLocaleString()):''}</td><td class="num">K ${l.balance.toLocaleString()}</td></tr>`).join('') || `<tr><td colspan="6" style="text-align:center;padding:16px;color:var(--ink-soft);">No postings to this account yet.</td></tr>`}</tbody>
        <tfoot><tr style="font-weight:700;background:#F3E9D3;"><td colspan="5" class="left">Closing balance</td><td class="num">K ${ledger.closingBalance.toLocaleString()}</td></tr></tfoot>
      </table></div>
    </div>`;
  optionalChangeTarget('glAccountSel').onchange = (e)=>{ App.finLedgerAccount = e.target.value; renderFinance(); };
}

function renderTrialBalanceTab(body, accounts, entries){
  const tb = trialBalance(entries, accounts);
  const totalDr = Calc.round1(tb.reduce((a,r)=>a+r.debit,0));
  const totalCr = Calc.round1(tb.reduce((a,r)=>a+r.credit,0));
  body.innerHTML = `
    <div class="panel">
      <h2>Trial Balance &mdash; ${currentTermName()}</h2>
      <div class="panel-sub">${Math.abs(totalDr-totalCr)<0.5? '<span style="color:var(--good);font-weight:600;">Balances \u2713</span>' : `<span style="color:var(--bad);font-weight:600;">Does not balance \u2014 off by K ${Calc.round1(Math.abs(totalDr-totalCr)).toLocaleString()}</span>`}</div>
      <div class="table-wrap"><table><thead><tr><th>Code</th><th class="left">Account</th><th>Debit (K)</th><th>Credit (K)</th></tr></thead>
        <tbody>${tb.map(r=>`<tr><td class="num">${r.code}</td><td class="left">${r.name}</td><td class="num">${r.debit? r.debit.toLocaleString():''}</td><td class="num">${r.credit? r.credit.toLocaleString():''}</td></tr>`).join('') || `<tr><td colspan="4" style="text-align:center;padding:16px;color:var(--ink-soft);">No postings yet this term.</td></tr>`}</tbody>
        <tfoot><tr style="font-weight:700;background:#F3E9D3;"><td colspan="2" class="left">Total</td><td class="num">${totalDr.toLocaleString()}</td><td class="num">${totalCr.toLocaleString()}</td></tr></tfoot>
      </table></div>
      <button class="btn line sm" id="tbExportBtn" style="margin-top:10px;">Export Excel</button>
    </div>`;
  document.getElementById('tbExportBtn').onclick = ()=> Export.toExcel(['Code','Account','Debit','Credit'], tb.map(r=>[r.code,r.name,r.debit,r.credit]), `Trial_Balance_${currentTermName().replace(/\s+/g,'_')}`, 'Trial Balance');
}

function renderStatementsTab(body, accounts, entries){
  const is = incomeStatement(entries, accounts);
  const bs = balanceSheet(entries, accounts, is.netSurplus);
  const cf = cashFlowStatement(entries, accounts);
  body.innerHTML = `
    <div class="empty-note">&#8505;&nbsp; Cash-basis statements built from your posted journal entries &mdash; not full-accrual audited statements. The Balance Sheet only truly balances once every recorded transaction (fee payments, income/expenses, procurement, payroll, assets) has gone through Finance rather than being entered elsewhere.</div>
    <div class="panel">
      <h2>Income Statement (Statement of Income &amp; Expenditure)</h2>
      <div class="table-wrap"><table><tbody>
        <tr style="font-weight:700;"><td class="left">Income</td><td></td></tr>
        ${is.income.map(r=>`<tr><td class="left" style="padding-left:20px;">${r.name}</td><td class="num">K ${r.amount.toLocaleString()}</td></tr>`).join('')}
        <tr style="font-weight:700;background:#F3E9D3;"><td class="left">Total Income</td><td class="num">K ${is.totalIncome.toLocaleString()}</td></tr>
        <tr style="font-weight:700;"><td class="left">Expenditure</td><td></td></tr>
        ${is.expense.map(r=>`<tr><td class="left" style="padding-left:20px;">${r.name}</td><td class="num">K ${r.amount.toLocaleString()}</td></tr>`).join('')}
        <tr style="font-weight:700;background:#F3E9D3;"><td class="left">Total Expenditure</td><td class="num">K ${is.totalExpense.toLocaleString()}</td></tr>
        <tr style="font-weight:700;background:#EEF3EC;"><td class="left">${is.netSurplus>=0?'Surplus':'Deficit'}</td><td class="num">K ${Math.abs(is.netSurplus).toLocaleString()}</td></tr>
      </tbody></table></div>
    </div>
    <div class="panel">
      <h2>Statement of Financial Position (Balance Sheet)</h2>
      <div class="table-wrap"><table><tbody>
        <tr style="font-weight:700;"><td class="left">Assets</td><td></td></tr>
        ${bs.assets.map(r=>`<tr><td class="left" style="padding-left:20px;">${r.name}</td><td class="num">K ${r.amount.toLocaleString()}</td></tr>`).join('')}
        <tr style="font-weight:700;background:#F3E9D3;"><td class="left">Total Assets</td><td class="num">K ${bs.totalAssets.toLocaleString()}</td></tr>
        <tr style="font-weight:700;"><td class="left">Liabilities</td><td></td></tr>
        ${bs.liabilities.map(r=>`<tr><td class="left" style="padding-left:20px;">${r.name}</td><td class="num">K ${r.amount.toLocaleString()}</td></tr>`).join('')}
        <tr style="font-weight:700;"><td class="left">Equity</td><td></td></tr>
        ${bs.equity.map(r=>`<tr><td class="left" style="padding-left:20px;">${r.name}</td><td class="num">K ${r.amount.toLocaleString()}</td></tr>`).join('')}
        <tr><td class="left" style="padding-left:20px;">Retained Surplus/(Deficit) for the period</td><td class="num">K ${is.netSurplus.toLocaleString()}</td></tr>
        <tr style="font-weight:700;background:#F3E9D3;"><td class="left">Total Liabilities + Equity</td><td class="num">K ${(bs.totalLiabilities+bs.totalEquity).toLocaleString()}</td></tr>
      </tbody></table></div>
      <div class="panel-sub">${bs.balances? '<span style="color:var(--good);">Balance Sheet balances \u2713</span>' : '<span style="color:var(--bad);">Does not balance \u2014 check for unposted or manually-adjusted transactions.</span>'}</div>
    </div>
    <div class="panel">
      <h2>Statement of Cash Flows (simplified, direct method)</h2>
      <div class="table-wrap"><table><tbody>
        <tr><td class="left">Total cash inflows</td><td class="num">K ${cf.inflow.toLocaleString()}</td></tr>
        <tr><td class="left">Total cash outflows</td><td class="num">K ${cf.outflow.toLocaleString()}</td></tr>
        <tr style="font-weight:700;background:#F3E9D3;"><td class="left">Net cash movement</td><td class="num">K ${cf.net.toLocaleString()}</td></tr>
      </tbody></table></div>
    </div>
    <button class="btn line sm" id="printStatementsBtn">Print all statements</button>
  `;
  document.getElementById('printStatementsBtn').onclick = ()=>{
    Export.printSection(document.getElementById('finTabBody').innerHTML, `Financial Statements - ${currentTermName()}`, 'portrait');
  };
}
