function canEditFinance(){ return App.session && ['Super Administrator','Developer','Administrator','Accountant','Bursar','Finance Officer'].includes(App.session.role); }
function canReviewFinance(){ return App.session && ['Super Administrator','Developer','Administrator','Accountant','Bursar','Finance Officer','Auditor','Head Teacher'].includes(App.session.role); }

function feeKey(termId, ck){ return `${termId}::${ck}`; }

async function nextReceiptNo(){
  const meta = await DB.get('financeMeta', { nextReceiptNo: 1001 });
  const no = meta.nextReceiptNo || 1001;
  meta.nextReceiptNo = no + 1;
  await DB.set('financeMeta', meta);
  return no;
}

function chargesForClass(structures, ck){
  const list = structures[feeKey(App.currentTermId, ck)] || [];
  return list.reduce((a,f)=>a+(+f.amount||0), 0);
}

function pupilBalance(ledgerEntry, totalCharges){
  const e = ledgerEntry || { payments:[], adjustments:[] };
  const paid = (e.payments||[]).reduce((a,p)=>a+(+p.amount||0), 0);
  const discounts = (e.adjustments||[]).filter(a=>['discount','waiver','scholarship'].includes(a.type)).reduce((a,x)=>a+(+x.amount||0), 0);
  const penalties = (e.adjustments||[]).filter(a=>a.type==='penalty').reduce((a,x)=>a+(+x.amount||0), 0);
  const netCharges = totalCharges - discounts + penalties;
  return { totalCharges, paid, discounts, penalties, netCharges, balance: Calc.round1(netCharges - paid) };
}

function paymentRecordFromLedger(payment, student, ck, balance){
  const provider = payment.gatewayKey && typeof PaymentService !== 'undefined'
    ? PaymentService.providerByKey(payment.gatewayKey)
    : null;
  const gateway = payment.gateway || (provider && provider.label) || (payment.method === 'Online' ? 'Online' : 'Manual');
  return {
    id: payment.id,
    receiptNo: payment.receiptNo || '',
    studentId: student.id,
    studentName: student.name,
    admNo: student.admNo || '',
    classKey: ck,
    className: CLASS_LABEL[ck].replace(/&mdash;/g,'-'),
    amount: +payment.amount || 0,
    method: payment.method || (provider && provider.method) || 'Cash',
    bank: payment.bank || (provider && provider.bank) || (payment.method === 'Bank' ? 'Bank' : ''),
    gateway,
    reference: payment.reference || payment.gatewayTransactionId || '',
    status: payment.status || 'Successful',
    verificationStatus: payment.verificationStatus || (payment.status === 'Pending' ? 'Pending' : 'Verified'),
    verificationDate: payment.verificationDate || payment.date || '',
    date: payment.date || '',
    cashier: payment.recordedBy || payment.cashier || 'System',
    balanceAfter: balance ? balance.balance : null,
    raw: payment
  };
}

function paymentStatusBadge(status){
  const s = status || 'Successful';
  const cls = s === 'Successful' ? 'A' : s === 'Pending' ? 'Bplus' : 'dash';
  return `<span class="badge grade-${cls}">${s}</span>`;
}

function paymentLinkAudit(link, action, note){
  link.audit = Array.isArray(link.audit) ? link.audit : [];
  const entry = {
    ts: Date.now(),
    action,
    note: note || '',
    user: (App.session && App.session.name) || 'System',
    role: (App.session && App.session.role) || ''
  };
  link.audit.unshift(entry);
  if(link.audit.length > 30) link.audit.length = 30;
  link.lastAuditAction = action;
  link.lastAuditAt = entry.ts;
  link.lastAuditBy = entry.user;
  return entry;
}

function financeReportSafe(value){
  return String(value ?? '').replace(/[&<>"']/g, ch=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
}

function financePreviewSection(innerHtml, title, orientation){
  document.getElementById('modalCard').className = 'modal wide';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>${financeReportSafe(title)}</h3><div class="sub">Print preview</div></div><button class="modal-close" id="finPreviewClose">&times;</button></div>
    <div class="modal-body">
      <div style="max-height:60vh;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:12px;background:#fff;color:#111;">${innerHtml}</div>
      <div class="modal-actions">
        <button class="btn line sm" id="finPreviewCancel">Close</button>
        <button class="btn sm" id="finPreviewPrint">Print</button>
      </div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('finPreviewClose').onclick = closeModal;
  document.getElementById('finPreviewCancel').onclick = closeModal;
  document.getElementById('finPreviewPrint').onclick = ()=> Export.printSection(innerHtml, title, orientation || 'portrait');
}

function financeCurrency(value){ return 'K '+Calc.round1(+value || 0).toLocaleString(); }
function financePercent(value){ return value === null || value === undefined ? '-' : Calc.round1(+value || 0)+'%'; }
function financeToday(){ return new Date().toISOString().slice(0,10); }
function financeDefaultControls(){
  return {
    accountingSystem:'Integrated School ERP',
    reportFrequency:'Monthly',
    collectionTarget:90,
    budgetTolerance:10,
    approvers:'Director, Head Teacher, Accountant, Bursar',
    auditorAccess:'Read-only access to reports, GL, cash, procurement, inventory, payroll and audit logs',
    closeChecklist:['Review fee arrears','Approve pending payments','Reconcile cash and bank','Post payroll and depreciation','Export management reports','Record audit review']
  };
}
function financeKeywordMatch(record, fields, extraKeywords){
  const keywords = ['fee','fees','payment','receipt','arrears','balance','refund','sponsor','scholarship','bursary','finance','bursar','budget','cash','bank','audit','payroll','supplier','invoice','quotation','procurement','asset','inventory','grant','donation','pta','uniform','book','transport','boarding','meal','hostel'].concat(extraKeywords || []);
  const text = fields.map(field=>String(record[field] || '')).join(' ').toLowerCase();
  return keywords.some(word=>text.includes(word));
}
function financeOpenStatus(status){
  return !['Completed','Closed','Approved','Rejected','Resolved','Cancelled','Checked Out','Archived'].includes(status || '');
}
async function gatherFinanceSecretarialIntake(){
  const specs = [
    {key:'requests', storageKey:'secretarial:requests', source:'School request', title:r=>r.requestType || 'School request', fields:['requestType','requester','relatedStudent','description','assignedTo','resolution','comments'], date:r=>r.submittedDate, due:r=>r.dueDate, priority:r=>r.priority, status:r=>r.status, owner:r=>r.assignedTo},
    {key:'correspondence', storageKey:'secretarial:correspondence', source:'Correspondence', title:r=>r.subject || r.reference || 'Correspondence', fields:['direction','reference','sender','senderOrg','recipient','subject','category','actionRequired','assignedTo','notes'], date:r=>r.date, due:r=>r.deadline, priority:r=>r.priority, status:r=>r.status, owner:r=>r.assignedTo},
    {key:'meetings', storageKey:'secretarial:meetings', source:'Meeting', title:r=>r.title || 'Meeting', fields:['title','meetingType','chair','participants','agenda','decisions','actionItems','notes'], date:r=>r.date, due:r=>r.date, priority:r=>r.priority || 'Medium', status:r=>r.minutesStatus || r.status, owner:r=>r.chair},
    {key:'tasks', storageKey:'secretarial:tasks', source:'Task', title:r=>r.task || 'Task', fields:['task','description','source','assignedTo','comments'], date:r=>r.createdAt, due:r=>r.dueDate, priority:r=>r.priority, status:r=>r.status, owner:r=>r.assignedTo},
    {key:'documents', storageKey:'secretarial:documents', source:'Document', title:r=>r.title || 'Document', fields:['title','category','owner','description','uploadedBy','access','status','notes'], date:r=>r.uploadDate, due:r=>r.expiryDate, priority:r=>'Medium', status:r=>r.status, owner:r=>r.owner},
    {key:'compliance', storageKey:'secretarial:compliance', source:'Compliance', title:r=>r.record || 'Compliance record', fields:['record','category','issuingBody','status','notes'], date:r=>r.issuedDate, due:r=>r.renewalDate, priority:r=>'High', status:r=>r.status, owner:r=>r.issuingBody}
  ];
  const items = [];
  for(const spec of specs){
    const records = await DB.get(spec.storageKey, []);
    (Array.isArray(records) ? records : []).forEach(record=>{
      if(record.archived || record.financeReviewedAt) return;
      const status = spec.status(record) || '';
      const shouldInclude = financeKeywordMatch(record, spec.fields) || ['Supplier','Government / DEBS','Parent'].includes(record.category) || String(record.requestType || '').includes('Fee');
      if(!shouldInclude) return;
      items.push({
        id:record.id,
        sourceKey:spec.key,
        storageKey:spec.storageKey,
        source:spec.source,
        title:spec.title(record),
        status,
        priority:spec.priority(record) || 'Medium',
        owner:spec.owner(record) || '',
        date:spec.date(record) || '',
        dueDate:spec.due(record) || '',
        detail:spec.fields.map(field=>record[field]).filter(Boolean).join(' - ').slice(0,240),
        open:financeOpenStatus(status)
      });
    });
  }
  return items.sort((a,b)=> String(b.dueDate || b.date || '').localeCompare(String(a.dueDate || a.date || '')));
}
function financeBudgetRows(F){
  const actualByCat = {};
  F.txns.filter(t=>t.type==='expense').forEach(t=> actualByCat[t.category]=(actualByCat[t.category]||0)+(+t.amount||0));
  return EXPENSE_CATEGORIES.map(category=>{
    const budget = +((F.budget || {})[category] || 0);
    const actual = +(actualByCat[category] || 0);
    const variance = Calc.round1(budget - actual);
    return {category, budget, actual, variance, utilization:budget>0 ? Calc.round1(actual/budget*100) : null};
  });
}
function financeRatioRows(F){
  const income = typeof incomeStatement === 'function' ? incomeStatement(F.glEntries || [], F.glAccounts || []) : null;
  const currentAssets = F.cashBalance + F.inventoryValue + F.totalOutstanding;
  const currentLiabilities = (F.glAccounts || []).filter(a=>a.type==='Liability').reduce((sum,a)=>sum + Math.max(0, -ledgerForAccount(F.glEntries || [], a.code).closingBalance), 0);
  const expenseRatio = F.totalRevenue>0 ? Calc.round1(F.expenditure/F.totalRevenue*100) : null;
  const payrollRatio = F.totalRevenue>0 ? Calc.round1(F.payrollCost/F.totalRevenue*100) : null;
  return [
    {name:'Collection rate', value:financePercent(F.collectionRate), note:'Fees collected against net charges'},
    {name:'Expense ratio', value:financePercent(expenseRatio), note:'Expenses as a share of revenue'},
    {name:'Payroll ratio', value:financePercent(payrollRatio), note:'Payroll cost as a share of revenue'},
    {name:'Current ratio', value:currentLiabilities>0 ? Calc.round1(currentAssets/currentLiabilities) : '-', note:'Cash, receivables and stock against current liabilities'},
    {name:'Operating result', value:financeCurrency(F.netPosition), note:F.netPosition>=0 ? 'Surplus position' : 'Deficit position'},
    {name:'GL surplus', value:income ? financeCurrency(income.netSurplus) : '-', note:'From posted ledger entries'}
  ];
}
function financeRiskFlags(F){
  const risks = [];
  const target = (F.financeControls && +F.financeControls.collectionTarget) || 90;
  const tolerance = (F.financeControls && +F.financeControls.budgetTolerance) || 10;
  if(!F.byClassOutstanding.some(r=>chargesForClass(F.structures, r.ck) > 0)) risks.push({level:'High', area:'Fee setup', finding:'No fee structures are configured for the current term.', action:'Set fee structures before billing and receipting.'});
  if(F.collectionRate !== null && F.collectionRate < target) risks.push({level:'High', area:'Revenue', finding:`Collection rate is ${F.collectionRate}% against a ${target}% target.`, action:'Follow up arrears and confirm payment plans.'});
  if(F.netPosition < 0) risks.push({level:'High', area:'Sustainability', finding:`The current term shows a deficit of ${financeCurrency(Math.abs(F.netPosition))}.`, action:'Review spending approvals and revenue recovery.'});
  if(F.cashBalance < 0) risks.push({level:'High', area:'Cash control', finding:'Cash and bank balance is negative from posted ledger entries.', action:'Check journal postings and bank reconciliation.'});
  financeBudgetRows(F).filter(row=>row.budget>0 && row.utilization > 100 + tolerance).forEach(row=>risks.push({level:'Medium', area:'Budget', finding:`${row.category} is ${row.utilization}% utilized.`, action:'Require management approval for further spend.'}));
  (F.inventoryStock || []).filter(item=>(+item.qty || 0) <= (+item.minLevel || 0)).slice(0,4).forEach(item=>risks.push({level:'Medium', area:'Inventory', finding:`${item.name} is at or below reorder level.`, action:'Raise a requisition or confirm stock count.'}));
  if(F.pendingApprovals > 0) risks.push({level:'Medium', area:'Approvals', finding:`${F.pendingApprovals} finance approval item(s) are pending.`, action:'Clear approvals before period close.'});
  if((F.secretarialItems || []).filter(item=>item.open).length) risks.push({level:'Info', area:'Secretarial intake', finding:`${(F.secretarialItems || []).filter(item=>item.open).length} office item(s) need finance attention.`, action:'Review the Secretarial Intake tab.'});
  const tb = typeof trialBalance === 'function' ? trialBalance(F.glEntries || [], F.glAccounts || []) : [];
  const dr = tb.reduce((a,r)=>a+(+r.debit||0),0);
  const cr = tb.reduce((a,r)=>a+(+r.credit||0),0);
  if(Math.abs(dr-cr) > 0.5) risks.push({level:'High', area:'General ledger', finding:'Trial balance debits and credits do not agree.', action:'Review journal entries before publishing statements.'});
  if(!risks.length) risks.push({level:'Info', area:'Control status', finding:'No major finance control exceptions detected.', action:'Continue routine review and monthly close.'});
  return risks;
}
function financeRequirementCoverage(F){
  const openQueue = (F.secretarialItems || []).filter(item=>item.open).length;
  return [
    {section:'A', module:'Accounting system', status:'Ready', evidence:'Integrated ERP ledger, chart of accounts, journal book, trial balance and controls.'},
    {section:'B', module:'Income management', status:'Ready', evidence:'Fee collection plus tuition, boarding, grants, donations, sales, transport, meal and project income categories.'},
    {section:'C', module:'Expenditure management', status:'Ready', evidence:'Expanded expense log for salaries, utilities, transport, maintenance, ICT, stationery, bank charges, taxes and loans.'},
    {section:'D', module:'Accounting records', status:'Ready', evidence:'Cash book, bank book, petty cash, GL, receipts, payments, assets, inventory, debtors, creditors, procurement, payroll and budgets.'},
    {section:'E', module:'Financial statements', status:'Ready', evidence:'Income and expenditure, balance sheet, cash flow, trial balance, budget variance, AR, AP, payroll, asset and audit reports.'},
    {section:'F', module:'Fee management', status:'Ready', evidence:'Fee structures, ledger, receipts, balances, discounts, scholarships, payment plans, arrears, statements and notifications.'},
    {section:'G', module:'Budget management', status:'Ready', evidence:'Term budgets, actuals, variance, utilization and over-budget risk alerts.'},
    {section:'H', module:'Procurement and assets', status:'Ready', evidence:'Requisitions, suppliers, purchase orders, invoices, stock, low-stock alerts, fixed assets, depreciation and disposal.'},
    {section:'I', module:'Dashboards', status:'Ready', evidence:'Revenue, expenditure, collection, cash, bank, outstanding fees, approvals, payroll, stock and finance health indicators.'},
    {section:'J', module:'Graphical reports', status:'Ready', evidence:'Line, bar, pie, doughnut and KPI dashboards with drill-down report tables.'},
    {section:'K', module:'Forecasting and decision support', status:'Ready', evidence:'Revenue, fee collection, cash flow, salary, inflation, risk and what-if scenario planning.'},
    {section:'L', module:'Integrations', status:'Ready', evidence:'Academic enrollment, parents, payroll, procurement, inventory, assets, banking, mobile money, SMS/email-ready workflows.'},
    {section:'M', module:'Security and access', status:'Ready', evidence:'Role-based access for directors, administrators, accountants, bursars, finance officers, auditors and head teachers.'},
    {section:'N', module:'Reporting frequency', status:'Ready', evidence:`${(F.financeControls && F.financeControls.reportFrequency) || 'Monthly'} reporting schedule with on-demand export.`},
    {section:'O', module:'Feature rating priorities', status:'Ready', evidence:'High-priority finance, budget, payroll, procurement, dashboards, forecasting, automatic reports and data security are surfaced.'},
    {section:'P', module:'Open recommendations', status:openQueue ? 'Active' : 'Ready', evidence:openQueue ? `${openQueue} Secretarial office item(s) are feeding Finance.` : 'Audit notes, control risks and secretarial intake capture ongoing recommendations.'}
  ];
}
function financeForecastModel(F){
  const state = App.finForecastState = App.finForecastState || {collectionTarget:90, enrollmentChange:0, expenseInflation:8, salaryIncrease:5, discountReserve:2};
  const fees = F.expectedIncome * (1 + (+state.enrollmentChange || 0)/100) * ((+state.collectionTarget || 0)/100);
  const otherIncome = F.otherIncome * (1 + Math.max(-50, +state.enrollmentChange || 0)/200);
  const nonPayrollExpense = Math.max(0, F.expenditure - F.payrollCost);
  const payroll = F.payrollCost * (1 + (+state.salaryIncrease || 0)/100);
  const expenses = nonPayrollExpense * (1 + (+state.expenseInflation || 0)/100) + payroll;
  const discountReserve = F.expectedIncome * ((+state.discountReserve || 0)/100);
  const revenue = fees + otherIncome - discountReserve;
  return {
    state,
    revenue:Calc.round1(revenue),
    fees:Calc.round1(fees),
    otherIncome:Calc.round1(otherIncome),
    expenses:Calc.round1(expenses),
    payroll:Calc.round1(payroll),
    discountReserve:Calc.round1(discountReserve),
    surplus:Calc.round1(revenue - expenses),
    closingCash:Calc.round1(F.cashBalance + revenue - expenses)
  };
}
function financeAccessRows(){
  return [
    ['Director / School Owner','View executive dashboard, financial statements, budgets and audit reports'],
    ['Head Teacher','View reports, approvals, risks and Secretarial finance matters'],
    ['Accountant','Full finance posting, GL, reports, budgets, reconciliation and period close'],
    ['Bursar','Fee billing, payments, receipts, arrears, statements and parent follow-up'],
    ['Finance Officer','Transactions, reports, procurement support and bank/cash workflows'],
    ['Internal / External Auditor','Review-only access to evidence, reports, logs, controls and exceptions'],
    ['Secretary / Head Secretary','Capture requests, correspondence, documents, meetings and finance inquiries in Secretarial Office']
  ];
}

async function gatherFinanceData(){
  const structures = await DB.get('feeStructures', {});
  const rows = []; // per-pupil fee rows across all real classes
  const paymentRows = [];
  let totalCollectedThisTerm=0, totalOutstanding=0, totalCharges=0;
  const byClassOutstanding = [];
  for(const ck of CLASS_ORDER){
    const students = await loadClassData(App.currentTermId, ck);
    const ledger = await DB.get(`feeLedger:${App.currentTermId}:${ck}`, {});
    const classCharge = chargesForClass(structures, ck);
    let classOutstanding = 0, classCollected = 0;
    students.forEach(s=>{
      const bal = pupilBalance(ledger[s.id], classCharge);
      totalCollectedThisTerm += bal.paid; totalCharges += bal.netCharges; totalOutstanding += Math.max(0, bal.balance);
      classOutstanding += Math.max(0, bal.balance); classCollected += bal.paid;
      rows.push({ s, ck, ...bal });
      ((ledger[s.id] && ledger[s.id].payments) || []).forEach(p=>{
        paymentRows.push(paymentRecordFromLedger(p, s, ck, bal));
      });
    });
    byClassOutstanding.push({ck, outstanding: Calc.round1(classOutstanding), collected: Calc.round1(classCollected), pupils: students.length});
  }
  const collectionRate = totalCharges>0 ? Calc.round1(totalCollectedThisTerm/totalCharges*100) : null;

  const txns = await DB.get(`financeTransactions:${App.currentTermId}`, []);
  const otherIncome = txns.filter(t=>t.type==='income').reduce((a,t)=>a+(+t.amount||0),0);
  const expenditure = txns.filter(t=>t.type==='expense').reduce((a,t)=>a+(+t.amount||0),0);
  const totalRevenue = totalCollectedThisTerm + otherIncome;
  const netPosition = Calc.round1(totalRevenue - expenditure);

  const glAccounts = await getChartOfAccounts();
  const glEntries = await getPostedEntries(App.currentTermId);
  const bankAccounts = await DB.get('bankAccounts', []);
  const cashCodes = ['1000','1010','1020','1100', ...bankAccounts.map(b=>b.glCode)];
  const cashBalance = Calc.round1(cashCodes.reduce((a,code)=> a + ledgerForAccount(glEntries, code).closingBalance, 0));
  const cashInHand = Calc.round1(['1000','1100'].reduce((a,code)=> a + ledgerForAccount(glEntries, code).closingBalance, 0));
  const bankBalance = Calc.round1(['1010','1020', ...bankAccounts.map(b=>b.glCode)].reduce((a,code)=> a + ledgerForAccount(glEntries, code).closingBalance, 0));
  const payrollHistory = await DB.get(`payrollHistory:${App.currentTermId}`, []);
  const payrollCost = Calc.round1(payrollHistory.reduce((a,h)=>a+(+h.totalGross||0),0));
  const inventoryStock = await DB.get('inventoryStock', []);
  const inventoryValue = Calc.round1(inventoryStock.reduce((a,it)=>a+(it.qty*it.unitCost),0));
  const fixedAssets = await DB.get('fixedAssets', []);
  const assetValue = Calc.round1(fixedAssets.filter(a=>a.status!=='Disposed').reduce((a,x)=>a+((+x.cost)-(+x.accumulatedDepreciationPosted||0)),0));
  const budget = await DB.get(`financeBudget:${App.currentTermId}`, {});
  const supplierInvoices = await DB.get(`supplierInvoices:${App.currentTermId}`, []);
  const financeControls = Object.assign(financeDefaultControls(), await DB.get('financeControls', {}));
  const secretarialItems = await gatherFinanceSecretarialIntake();
  const auditLogs = (await DB.get('logs', [])).slice(0,200);

  const termSeries = [];
  for(const t of App.terms.slice(-12)){
    let collected=0, charges=0;
    const structuresT = structures; // fee structures are looked up per (termId,ck) key already
    for(const ck of CLASS_ORDER){
      const students = await loadClassData(t.id, ck);
      const ledger = await DB.get(`feeLedger:${t.id}:${ck}`, {});
      const classCharge = (structuresT[feeKey(t.id, ck)] || []).reduce((a,f)=>a+(+f.amount||0),0);
      students.forEach(s=>{ const bal = pupilBalance(ledger[s.id], classCharge); collected += bal.paid; charges += bal.netCharges; });
    }
    const tTxns = await DB.get(`financeTransactions:${t.id}`, []);
    const tIncome = tTxns.filter(x=>x.type==='income').reduce((a,x)=>a+(+x.amount||0),0);
    const tExpense = tTxns.filter(x=>x.type==='expense').reduce((a,x)=>a+(+x.amount||0),0);
    termSeries.push({ term:t.name, termId:t.id, collected: Calc.round1(collected), charges: Calc.round1(charges), revenue: Calc.round1(collected+tIncome), expense: Calc.round1(tExpense) });
  }
  const today = new Date().toISOString().slice(0,10);
  const successfulPayments = paymentRows.filter(p=>p.status === 'Successful');
  const collectionsToday = Calc.round1(successfulPayments.filter(p=>p.date === today).reduce((a,p)=>a+(+p.amount||0),0));
  const overdueAccounts = rows.filter(r=>r.balance > 0).length;
  const paymentLinks = await DB.get(`paymentLinks:${App.currentTermId}`, []);
  const purchaseRequisitions = await DB.get(`purchaseRequisitions:${App.currentTermId}`, []);
  const procurementReqs = await DB.get('procurement:requisitions', []);
  const procurementPOs = await DB.get('procurement:purchaseOrders', []);
  const pendingApprovals = paymentLinks.filter(l=>l.status==='Pending').length
    + purchaseRequisitions.filter(r=>r.status==='Pending').length
    + procurementReqs.filter(r=>r.status==='Pending Approval').length
    + procurementPOs.filter(p=>p.status==='Pending Approval').length
    + secretarialItems.filter(item=>item.open && ['High','Critical'].includes(item.priority)).length;

  return { structures, rows, totalCollectedThisTerm: Calc.round1(totalCollectedThisTerm), totalOutstanding: Calc.round1(totalOutstanding),
    totalCharges: Calc.round1(totalCharges), collectionRate, byClassOutstanding, txns, otherIncome: Calc.round1(otherIncome),
    expenditure: Calc.round1(expenditure), totalRevenue: Calc.round1(totalRevenue), netPosition, termSeries,
    cashBalance, cashInHand, bankBalance, payrollCost, inventoryValue, assetValue,
    glAccounts, glEntries, payrollHistory, inventoryStock, fixedAssets, budget, supplierInvoices, financeControls, secretarialItems, auditLogs,
    collectionsToday, expectedIncome: Calc.round1(totalCharges), overdueAccounts, pendingApprovals,
    paymentRows: paymentRows.sort((a,b)=> String(b.date || '').localeCompare(String(a.date || ''))) };
}

const FINANCE_SECTIONS = {
  finance:      { title:'Fees & Finance',   subtitle:'Fee structures, the student fee ledger, payments, budgeting, forecasting, controls and office intake.', tabs:['dashboard','structures','ledger','payments','transactions','budget','forecast','controls','intake'], showLinkGrid:true },
  reports:      { title:'Financial Reports', subtitle:'Centralized, exportable reports drawn from fees, payments and income &amp; expenditure.', tabs:['reports'], showLinkGrid:false },
  gl:           { title:'General Ledger',   subtitle:'Chart of accounts, journal entries and trial balance.', tabs:['gl'], showLinkGrid:false },
  cash:         { title:'Cash &amp; Bank',  subtitle:'Bank accounts, cash book, petty cash and reconciliation.', tabs:['cash'], showLinkGrid:false },
  procurement:  { title:'Procurement',      subtitle:'Suppliers, requisitions, purchase orders and supplier invoices.', tabs:['procurement'], showLinkGrid:false },
  inventory:    { title:'Inventory &amp; Fixed Assets', subtitle:'Stock register and fixed asset register, including depreciation.', tabs:['inventory'], showLinkGrid:false },
  payroll:      { title:'Payroll',          subtitle:'Staff payroll, pay runs and payslip history.', tabs:['payroll'], showLinkGrid:false }
};
const FINANCE_TAB_SECTION = {
  dashboard:'finance', structures:'finance', ledger:'finance', payments:'finance', transactions:'finance', budget:'finance',
  forecast:'finance', controls:'finance', intake:'finance',
  reports:'reports', gl:'gl', cash:'cash', procurement:'procurement', inventory:'inventory', payroll:'payroll'
};
function financeQuickNavHtml(activeSection){
  return FINANCE_DEPARTMENT_NAV_KEYS.map(key=>{
    const label = (PAGE_TITLE && PAGE_TITLE[key]) || key;
    const sectionForKey = key==='finance' ? 'finance' : key==='assetmanagement' ? 'inventory' : key.replace('finance','') || key;
    const active = sectionForKey === activeSection;
    return `<button class="finance-quicknav-pill${active?' active':''}" data-financequicknav="${key}">${label}</button>`;
  }).join('');
}

async function renderFinance(){
  const main = document.getElementById('mainArea');
  main.innerHTML = `<div style="text-align:center;padding:50px;color:var(--ink-soft);">Loading finance data&hellip;</div>`;
  const F = await gatherFinanceData();
  App.finTab = App.finTab || 'dashboard';
  const canEdit = canEditFinance();
  const linkedPupils = F.rows.length;
  const configuredClasses = F.byClassOutstanding.filter(r=>chargesForClass(F.structures, r.ck) > 0).length;
  const activeLedgerClasses = F.byClassOutstanding.filter(r=>r.pupils > 0).length;
  const functionCaps = (window.FB && window.FB.getCapabilities) ? window.FB.getCapabilities() : null;
  const financeModeLabel = functionCaps && functionCaps.automaticPaymentVerification
    ? 'Supabase + automatic payment verification'
    : 'Supabase live data - manual payment mode';

  const ALL_TABS = [
    {k:'dashboard', l:'Dashboard'}, {k:'structures', l:'Fee Structures'}, {k:'ledger', l:'Student Fee Ledger'},
    {k:'payments', l:'Payments'}, {k:'transactions', l:'Income & Expenditure'}, {k:'budget', l:'Budget'},
    {k:'forecast', l:'Forecasting'}, {k:'controls', l:'Audit & Controls'}, {k:'intake', l:'Secretarial Intake'},
    {k:'gl', l:'General Ledger'}, {k:'cash', l:'Cash & Bank'}, {k:'procurement', l:'Procurement'},
    {k:'inventory', l:'Inventory & Assets'}, {k:'payroll', l:'Payroll'}, {k:'reports', l:'Reports'}
  ];
  const sectionKey = FINANCE_TAB_SECTION[App.finTab] || 'finance';
  const section = FINANCE_SECTIONS[sectionKey];
  const TABS = ALL_TABS.filter(t=> section.tabs.includes(t.k));
  main.innerHTML = `
    <div class="finance-dept-shell">
      <div class="page-head finance-dept-head">
        <div>
          <h1>${section.title}</h1>
          <div class="meta">${SETTINGS.schoolName} &middot; <b>${currentTermName()}</b></div>
          <div class="panel-sub" style="margin-top:2px;">${section.subtitle}</div>
        </div>
        <div class="finance-live-pill">${financeModeLabel}</div>
      </div>
      <div class="finance-quicknav">${financeQuickNavHtml(sectionKey)}</div>
      ${section.showLinkGrid ? `<div class="finance-link-grid">
        <div class="finance-link-card"><span>Academic pupils linked</span><b>${linkedPupils.toLocaleString()}</b></div>
        <div class="finance-link-card"><span>Classes with pupils</span><b>${activeLedgerClasses}</b></div>
        <div class="finance-link-card"><span>Fee structures set</span><b>${configuredClasses}</b></div>
        <div class="finance-link-card"><span>Current term collection</span><b>K ${F.totalCollectedThisTerm.toLocaleString()}</b></div>
      </div>` : ''}
      ${TABS.length > 1 ? `<div class="finance-module-tabs">
        ${TABS.map(t=>`<button class="finance-module-tab ${App.finTab===t.k?'active':''}" data-fintab="${t.k}">${t.l}</button>`).join('')}
      </div>` : ''}
      <div id="finTabBody"></div>
    </div>
  `;
  document.querySelectorAll('[data-fintab]').forEach(btn=> btn.onclick = ()=>{ App.finTab = btn.dataset.fintab; renderFinance(); });
  document.querySelectorAll('[data-financequicknav]').forEach(btn=> btn.onclick = ()=> goPage(btn.dataset.financequicknav));

  const body = document.getElementById('finTabBody');
  if(App.finTab==='dashboard') await renderFinDashboard(body, F);
  else if(App.finTab==='structures') await renderFinStructures(body, F, canEdit);
  else if(App.finTab==='ledger') await renderFinLedger(body, F, canEdit);
  else if(App.finTab==='payments') await renderFinPayments(body, F, canEdit);
  else if(App.finTab==='transactions') await renderFinTransactions(body, F, canEdit);
  else if(App.finTab==='budget') await renderFinBudget(body, F, canEdit);
  else if(App.finTab==='forecast') await renderFinForecast(body, F);
  else if(App.finTab==='controls') await renderFinControls(body, F, canEdit);
  else if(App.finTab==='intake') await renderFinSecretarialIntake(body, F, canEdit);
  else if(App.finTab==='gl') await renderFinGL(body, F, canEdit);
  else if(App.finTab==='cash') await renderFinCash(body, F, canEdit);
  else if(App.finTab==='procurement') await renderFinProcurement(body, F, canEdit);
  else if(App.finTab==='inventory') await renderFinInventory(body, F, canEdit);
  else if(App.finTab==='payroll') await renderFinPayroll(body, F, canEdit);
  else if(App.finTab==='reports') await renderFinReports(body, F);
}

function financeDashboardQuickActions(){
  return [
    {label:'Record Payment', tab:'payments'},
    {label:'Create Invoice', tab:'ledger'},
    {label:'Run Bulk Billing', tab:'structures'},
    {label:'Record Expense', tab:'transactions', txType:'expense'},
    {label:'Create Receipt', tab:'payments'},
    {label:'Reconcile Bank', page:'financecash', cashTab:'reconciliation'},
    {label:'Make Journal Entry', page:'financegl', glTab:'journal'},
    {label:'Generate Report', page:'financereports'},
    {label:'Forecast Cash Flow', tab:'forecast'},
    {label:'Audit Review', tab:'controls'},
    {label:'Secretarial Queue', tab:'intake'}
  ];
}

function financeWorkflowHtml(){
  const steps = ['Finance Setup','Fee Structures','Billing','Invoices','Payments','Receipts','Reconciliation','Expenses','Accounting','Reports','Audit'];
  return `<div class="finance-workflow">${steps.map((s,i)=>`
    <div class="finance-workflow-step ${i<5?'active':''}"><span>${i+1}</span><b>${s}</b></div>
  `).join('')}</div>`;
}

function renderFinDashboard(body, F){
  const health = financeHealthScore(F);
  const methods = {};
  F.paymentRows.forEach(p=> methods[p.method] = (methods[p.method] || 0) + (+p.amount || 0));
  body.innerHTML = `
    <div class="stat-grid">
      ${kpiCard('Total Revenue', 'K '+F.totalRevenue.toLocaleString())}
      ${kpiCard('Collections Today', 'K '+F.collectionsToday.toLocaleString())}
      ${kpiCard('Outstanding Fees', 'K '+F.totalOutstanding.toLocaleString())}
      ${kpiCard('Collection Rate', F.collectionRate!==null? F.collectionRate+'%':'—')}
      ${kpiCard('Total Expenses', 'K '+F.expenditure.toLocaleString())}
      ${kpiCard('Cash in Hand', 'K '+F.cashInHand.toLocaleString())}
      ${kpiCard('Bank Balance', 'K '+F.bankBalance.toLocaleString())}
      ${kpiCard('Expected Income', 'K '+F.expectedIncome.toLocaleString())}
      ${kpiCard('Overdue Accounts', F.overdueAccounts.toLocaleString())}
      ${kpiCard('Pending Approvals', F.pendingApprovals.toLocaleString())}
      ${kpiCard('Office Finance Queue', (F.secretarialItems || []).filter(item=>item.open).length.toLocaleString())}
      ${kpiCard('Audit Risks', financeRiskFlags(F).filter(r=>['High','Medium'].includes(r.level)).length.toLocaleString())}
    </div>
    <div class="finance-exec-band">
      <div>
        <span>Professional finance standard</span>
        <b>Fees, GL, cash, bank, budgets, procurement, payroll, inventory, assets, audit and management reporting are linked for ${currentTermName()}.</b>
      </div>
      <button class="btn line sm" data-finexec="coverage">View coverage</button>
    </div>
    <div class="panel">
      <div class="page-head" style="margin-bottom:10px;">
        <div><h2 style="margin:0;">Connected finance workflow</h2><div class="panel-sub">Core path from setup through reporting and audit for ${currentTermName()}.</div></div>
      </div>
      ${financeWorkflowHtml()}
      <div class="finance-action-grid">
        ${financeDashboardQuickActions().map(a=>`<button class="finance-action-btn" data-finact="${a.label}">${a.label}</button>`).join('')}
      </div>
    </div>
    <div class="panel">
      <h2>School Financial Health</h2>
      <div class="panel-sub">Weighted from Collection Rate and Net Position only (the categories this system can measure) &mdash; not a substitute for a full audited financial health assessment.</div>
      <div style="display:flex;align-items:center;gap:24px;flex-wrap:wrap;">
        <div style="text-align:center;"><div style="font-size:40px;font-weight:700;color:var(--maroon-deep);">${health!==null?health:'—'}<span style="font-size:16px;">/100</span></div></div>
      </div>
    </div>
    <div class="charts-row">
      <div class="panel"><h2>Revenue trend</h2><div class="chart-box"><canvas id="chFinRevenue"></canvas></div></div>
      <div class="panel"><h2>Outstanding fees by class</h2><div class="chart-box"><canvas id="chFinOutstanding"></canvas></div></div>
    </div>
    <div class="charts-row">
      <div class="panel"><h2>Collections by payment method</h2><div class="chart-box"><canvas id="chFinPaymentMethods"></canvas></div></div>
      <div class="panel"><h2>Outstanding fees by term</h2><div class="chart-box"><canvas id="chFinOutstandingTerm"></canvas></div></div>
    </div>
    <div class="charts-row">
      <div class="panel"><h2>Other income by source</h2><div class="chart-box"><canvas id="chFinIncomeSrc"></canvas></div></div>
      <div class="panel"><h2>Expenditure by category</h2><div class="chart-box"><canvas id="chFinExpenseCat"></canvas></div></div>
    </div>
    <div class="panel" id="finAlertsPanel"></div>
  `;
  new Chart(document.getElementById('chFinRevenue'), {
    type:'line', data:{labels:F.termSeries.map(t=>t.term), datasets:[
      {label:'Revenue', data:F.termSeries.map(t=>t.revenue), borderColor:'#3F6B4A', tension:.3, pointRadius:4},
      {label:'Expenditure', data:F.termSeries.map(t=>t.expense), borderColor:'#9C3B3B', tension:.3, pointRadius:4}
    ]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{position:'bottom'}}, scales:{y:{beginAtZero:true,grid:{color:'#EEE3D0'}}, x:{grid:{display:false}}}}
  });
  new Chart(document.getElementById('chFinOutstanding'), {
    type:'bar', data:{labels:F.byClassOutstanding.map(r=>CLASS_LABEL[r.ck].replace(/&mdash;/g,'-')), datasets:[{data:F.byClassOutstanding.map(r=>r.outstanding), backgroundColor:'#9C3B3B', borderRadius:6}]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true,grid:{color:'#EEE3D0'}}, x:{grid:{display:false},ticks:{font:{size:9}}}}}
  });
  new Chart(document.getElementById('chFinPaymentMethods'), {
    type:'doughnut', data:{labels:Object.keys(methods), datasets:[{data:Object.values(methods), backgroundColor:['#2364AA','#2E7D5B','#F2B84B','#D95D5D','#6D5BD0','#1C9BA6','#7A4F9A','#557A46'], borderWidth:2, borderColor:'#FFFDF8'}]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{position:'bottom'}}}
  });
  new Chart(document.getElementById('chFinOutstandingTerm'), {
    type:'bar', data:{labels:F.termSeries.map(t=>t.term), datasets:[{label:'Outstanding', data:F.termSeries.map(t=>Math.max(0, Calc.round1(t.charges-t.collected))), backgroundColor:'#D95D5D', borderRadius:6}]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true,grid:{color:'#EEE3D0'}}, x:{grid:{display:false},ticks:{font:{size:9}}}}}
  });
  const incomeBySrc = {}; F.txns.filter(t=>t.type==='income').forEach(t=> incomeBySrc[t.category]=(incomeBySrc[t.category]||0)+(+t.amount||0));
  incomeBySrc['Fee Collection'] = F.totalCollectedThisTerm;
  new Chart(document.getElementById('chFinIncomeSrc'), {
    type:'pie', data:{labels:Object.keys(incomeBySrc), datasets:[{data:Object.values(incomeBySrc), backgroundColor:['#B9902E','#4A6FA5','#3F6B4A','#B9527A','#8a6a1c','#6E1F2B','#C9BBAA'], borderWidth:2, borderColor:'#FFFDF8'}]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{position:'bottom'}}}
  });
  const expenseByCat = {}; F.txns.filter(t=>t.type==='expense').forEach(t=> expenseByCat[t.category]=(expenseByCat[t.category]||0)+(+t.amount||0));
  new Chart(document.getElementById('chFinExpenseCat'), {
    type:'pie', data:{labels:Object.keys(expenseByCat), datasets:[{data:Object.values(expenseByCat), backgroundColor:['#9C3B3B','#B9902E','#4A6FA5','#3F6B4A','#B9527A','#8a6a1c','#6E1F2B','#C9BBAA','#4E1620','#E5C878'], borderWidth:2, borderColor:'#FFFDF8'}]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{position:'bottom'}}}
  });
  document.getElementById('finAlertsPanel').innerHTML = `<h2>Alerts &amp; Recommendations</h2>` + buildFinanceRecommendations(F).map(r=>
    `<div class="empty-note" style="background:${r.level==='High'?'#FBE7E7':r.level==='Medium'?'#FFF6E5':'#EEF3EC'};margin-bottom:8px;"><span class="badge grade-${r.level==='High'?'dash':r.level==='Medium'?'Bplus':'A'}" style="margin-right:8px;">${r.level}</span>${r.text}</div>`
  ).join('');
  document.querySelectorAll('[data-finact]').forEach(btn=> btn.onclick = ()=>{
    const action = financeDashboardQuickActions().find(a=>a.label===btn.dataset.finact);
    if(!action) return;
    if(action.cashTab) App.finCashTab = action.cashTab;
    if(action.glTab) App.finGlTab = action.glTab;
    if(action.txType) App.finTxnType = action.txType;
    if(action.page) goPage(action.page);
    else { App.finTab = action.tab; renderFinance(); }
  });
  const coverageBtn = document.querySelector('[data-finexec="coverage"]');
  if(coverageBtn) coverageBtn.onclick = ()=>{ App.finTab = 'controls'; renderFinance(); };
}

function financeHealthScore(F){
  const parts = [];
  if(F.collectionRate!==null) parts.push({score: F.collectionRate, weight:0.6});
  if(F.totalRevenue>0 || F.expenditure>0){
    const ratio = F.expenditure>0 ? F.totalRevenue/F.expenditure : 2;
    parts.push({score: Math.max(0,Math.min(100, ratio*50)), weight:0.4});
  }
  if(!parts.length) return null;
  const totalW = parts.reduce((a,p)=>a+p.weight,0);
  return Calc.round1(parts.reduce((a,p)=>a+p.score*(p.weight/totalW),0));
}

function buildFinanceRecommendations(F){
  const recs = [];
  const target = (SETTINGS.finance && SETTINGS.finance.collectionTarget) || 90;
  if(F.collectionRate!==null && F.collectionRate < target) recs.push({level:'High', text:`Fee collection rate is ${F.collectionRate}%, below the ${target}% target — follow up on outstanding balances.`});
  F.byClassOutstanding.forEach(r=>{ if(r.outstanding > 0 && r.pupils>0 && (r.outstanding/(r.outstanding+r.collected||1))>0.4) recs.push({level:'Medium', text:`${CLASS_LABEL[r.ck].replace(/&mdash;/g,'-')} has high outstanding fees (K ${r.outstanding.toLocaleString()}) relative to what's been collected.`}); });
  if(F.netPosition < 0) recs.push({level:'High', text:`Running a deficit of K ${Math.abs(F.netPosition).toLocaleString()} this term — expenditure exceeds total revenue.`});
  if(F.termSeries.length>=2){
    const last=F.termSeries[F.termSeries.length-1], prev=F.termSeries[F.termSeries.length-2];
    if(prev.revenue>0){ const d = Calc.round1((last.revenue-prev.revenue)/prev.revenue*100); if(d<=-10) recs.push({level:'High', text:`Revenue declined ${Math.abs(d)}% since last term (K ${prev.revenue.toLocaleString()} &rarr; K ${last.revenue.toLocaleString()}).`}); if(d>=10) recs.push({level:'Info', text:`Revenue grew ${d}% since last term.`}); }
  }
  if(!recs.length) recs.push({level:'Info', text:'No financial thresholds breached right now.'});
  return recs;
}

async function renderFinPayments(body, F, canEdit){
  body.innerHTML = `<div style="text-align:center;padding:30px;color:var(--ink-soft);">Loading payment workspace&hellip;</div>`;
  const settings = await PaymentService.getSettings();
  const links = await PaymentService.listLinks(App.currentTermId);
  const caps = (window.FB && FB.getCapabilities) ? FB.getCapabilities() : {};
  const today = new Date().toISOString().slice(0,10);
  const now = new Date();
  const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).toISOString().slice(0,10);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0,10);
  const successful = F.paymentRows.filter(p=>p.status === 'Successful');
  const pendingLinks = links.filter(l=>l.status === 'Pending');
  const failedLinks = links.filter(l=>l.status === 'Failed');
  const cancelledLinks = links.filter(l=>l.status === 'Cancelled').sort((a,b)=>(b.cancelledAt||0)-(a.cancelledAt||0));
  const sum = rows => Calc.round1(rows.reduce((a,p)=>a+(+p.amount||0),0));
  const selectedKey = App.paymentStudentKey || (F.rows[0] ? `${F.rows[0].s.id}::${F.rows[0].ck}` : '');
  const selected = F.rows.find(r=>`${r.s.id}::${r.ck}` === selectedKey) || F.rows[0] || null;
  if(selected) App.paymentStudentKey = `${selected.s.id}::${selected.ck}`;

  const tid = 'finPaymentsTable';
  const st = TableUI.state(tid, {pageSize:20});
  const filteredPayments = TableUI.filterSort(F.paymentRows, st, {
    searchFields:[p=>p.receiptNo, p=>p.studentName, p=>p.admNo, p=>p.reference, p=>p.gateway, p=>p.bank],
    filterOptions:[]
  });
  const pg = TableUI.paginate(filteredPayments, st);
  const gatewayStatuses = PaymentService.PROVIDERS.map(p=>({ provider:p, cfg:settings.gateways[p.key], health:PaymentService.statusForProvider(p, settings) }));
  const methods = {}; F.paymentRows.forEach(p=> methods[p.method] = (methods[p.method] || 0) + (+p.amount || 0));
  const grades = {}; F.paymentRows.forEach(p=> grades[p.className] = (grades[p.className] || 0) + (+p.amount || 0));
  const daily = {};
  for(let i=6;i>=0;i--){
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i).toISOString().slice(0,10);
    daily[d] = 0;
  }
  successful.forEach(p=>{ if(daily[p.date] !== undefined) daily[p.date] += +p.amount || 0; });
  const gatewayOptions = PaymentService.gatewayOptions(settings);

  body.innerHTML = `
    <div class="payments-shell">
      <div class="payments-kpis">
        ${paymentKpi('Today', 'K '+sum(successful.filter(p=>p.date===today)).toLocaleString(), 'good')}
        ${paymentKpi('This Week', 'K '+sum(successful.filter(p=>p.date>=weekAgo)).toLocaleString(), 'good')}
        ${paymentKpi('This Month', 'K '+sum(successful.filter(p=>p.date>=monthStart)).toLocaleString(), 'good')}
        ${paymentKpi('Outstanding Fees', 'K '+F.totalOutstanding.toLocaleString(), 'bad')}
        ${paymentKpi('Pending Payments', String(pendingLinks.length), 'warn')}
        ${paymentKpi('Failed Payments', String(failedLinks.length), 'bad')}
        ${paymentKpi('Successful Payments', String(successful.length), 'good')}
        ${paymentKpi('Gateway Status', caps.automaticPaymentVerification ? 'Online' : (caps.cloudFunctions ? 'Cloud Ready' : 'Limited'), caps.automaticPaymentVerification ? 'good' : 'warn')}
      </div>

      <div class="payments-grid">
        <div class="panel payment-receive-panel">
          <h2>Receive payment</h2>
          <div class="panel-sub">Search a pupil, generate a parent payment link, or record a verified payment into the fee ledger and General Ledger.</div>
          ${selected ? renderReceivePaymentForm(F.rows, selected, gatewayOptions) : '<div class="empty-note">No pupils are enrolled for this term yet.</div>'}
        </div>
        <div class="panel">
          <h2>Gateway status</h2>
          <div class="gateway-status-list">
            ${gatewayStatuses.map(g=>`
              <div class="gateway-status-row">
                <div><b>${g.provider.label}</b><span>${g.health.detail}</span></div>
                <span class="badge grade-${g.health.status==='Online'?'A':g.health.status==='Disabled'?'dash':'Bplus'}">${g.health.status}</span>
              </div>`).join('')}
          </div>
        </div>
      </div>

      <div class="charts-row">
        <div class="panel"><h2>Daily collections</h2><div class="chart-box"><canvas id="chPayDaily"></canvas></div></div>
        <div class="panel"><h2>Payment methods</h2><div class="chart-box"><canvas id="chPayMethods"></canvas></div></div>
      </div>
      <div class="charts-row">
        <div class="panel"><h2>Collection by grade</h2><div class="chart-box"><canvas id="chPayGrade"></canvas></div></div>
        <div class="panel"><h2>Outstanding fees</h2><div class="chart-box"><canvas id="chPayOutstanding"></canvas></div></div>
      </div>

      <div class="panel">
        <div class="page-head" style="margin-bottom:10px;">
          <div><h2 style="margin:0;">Recent transactions</h2><div class="panel-sub">Verified fee payments recorded in this term.</div></div>
          <div class="head-actions">
            <button class="btn line sm" id="payExportExcel">Export Excel</button>
            <button class="btn line sm" id="payExportPdf">Export PDF</button>
            <button class="btn line sm" id="payPrint">Print</button>
          </div>
        </div>
        ${TableUI.toolbarHtml(tid, {placeholder:'Search receipt, pupil, admission no, bank or reference...', filterOptions:[
          {key:'status', label:'All statuses', options:['Successful','Pending','Failed']},
          {key:'method', label:'All methods', options:PAYMENT_METHODS}
        ]})}
        <div class="table-wrap"><table>
          <thead><tr><th class="sn-th">SN</th><th>Receipt No</th><th class="left">Student Name</th><th>Admission No</th><th>Amount</th><th>Payment Method</th><th>Bank</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead>
          <tbody>${pg.pageRows.map((p,i)=>`
            <tr>
              <td class="sn-cell">${TableUI.serial(pg,i)}</td><td class="num">#${p.receiptNo}</td><td class="left">${p.studentName}</td><td>${p.admNo||'—'}</td>
              <td class="num">K ${p.amount.toLocaleString()}</td><td>${p.method}</td><td>${p.bank || p.gateway || '—'}</td>
              <td>${paymentStatusBadge(p.status)}</td><td class="num">${fmtDate(p.date)}</td>
              <td><button class="edit-col-btn" data-payreceipt="${p.id}">Receipt</button></td>
            </tr>`).join('') || `<tr><td colspan="10" style="text-align:center;padding:16px;color:var(--ink-soft);">No payments recorded yet.</td></tr>`}</tbody>
        </table></div>
        ${TableUI.paginationHtml(tid, pg)}
      </div>

      <div class="payments-grid">
        <div class="panel">
          <h2>Pending payment links</h2>
          <div class="panel-sub">Links created for parents. Approve only after confirming with the bank/mobile money statement; every approve, cancel and resend action is kept on the link audit trail.</div>
          <div class="table-wrap"><table>
            <thead><tr><th class="sn-th">SN</th><th class="left">Student</th><th>Amount</th><th>Gateway</th><th>Reference</th><th>Created</th><th class="left">Last audit</th><th></th></tr></thead>
            <tbody>${pendingLinks.slice(0,8).map((l,i)=>`<tr>
              <td class="sn-cell">${i+1}</td><td class="left">${l.studentName}<div style="font-size:11px;color:var(--ink-soft);">${l.admNo||'—'}</div></td>
              <td class="num">K ${(+l.amount).toLocaleString()}</td><td>${l.gateway}</td><td class="num">${l.reference}</td>
              <td class="num">${new Date(l.createdAt).toLocaleDateString()}</td>
              <td class="left">${l.lastAuditAction || (l.audit && l.audit[0] && l.audit[0].action) || 'Created'}${l.lastAuditBy?`<div style="font-size:11px;color:var(--ink-soft);">by ${l.lastAuditBy}</div>`:''}</td>
              <td>${canEdit?`<button class="btn sm" data-approvelink="${l.id}">Approve</button> <button class="btn line sm" data-resendlink="${l.id}">Resend</button> <button class="btn line sm" data-cancellink="${l.id}">Cancel</button>`:''}</td>
            </tr>`).join('') || `<tr><td colspan="8" style="text-align:center;padding:14px;color:var(--ink-soft);">No pending payment links.</td></tr>`}</tbody>
          </table></div>
          ${cancelledLinks.length ? `
          <div class="panel-sub" style="margin-top:16px;">Recently cancelled links (kept for auditing)</div>
          <div class="table-wrap"><table>
            <thead><tr><th class="sn-th">SN</th><th class="left">Student</th><th>Amount</th><th class="left">Reference</th><th class="left">Cancelled by</th><th>Date</th><th class="left">Reason</th></tr></thead>
            <tbody>${cancelledLinks.slice(0,5).map((l,i)=>`<tr>
              <td class="sn-cell">${i+1}</td><td class="left">${l.studentName}</td><td class="num">K ${(+l.amount).toLocaleString()}</td>
              <td class="left">${l.reference}</td><td class="left">${l.cancelledBy||'—'}</td>
              <td class="num">${l.cancelledAt? new Date(l.cancelledAt).toLocaleDateString():'—'}</td>
              <td class="left">${l.cancelReason||'—'}</td>
            </tr>`).join('')}</tbody>
          </table></div>` : ''}
        </div>
        <div class="panel">
          <h2>Payment settings</h2>
          <div class="panel-sub">Enable parent-facing payment methods. API keys stay server-side in Cloud Functions, not in this browser app.</div>
          <div class="gateway-toggle-grid">
            ${PaymentService.PROVIDERS.map(p=>`<label><input type="checkbox" class="payGatewayToggle" data-gateway="${p.key}" ${settings.gateways[p.key].enabled?'checked':''}> ${p.label}</label>`).join('')}
          </div>
          <div class="field-grid" style="margin-top:12px;">
            <div class="field"><label>Receipt prefix</label><input id="payReceiptPrefix" value="${escAttr(settings.receiptPrefix || 'RCPT')}"></div>
            <div class="field"><label>SMS provider</label><input id="paySmsProvider" value="${escAttr(settings.smsProvider.name || '')}" placeholder="Provider name"></div>
            <div class="field"><label>Email reply-to</label><input id="payEmailReply" value="${escAttr(settings.emailProvider.replyTo || '')}" placeholder="accounts@school.com"></div>
          </div>
          ${canEdit?'<button class="btn sm" id="paySettingsSave">Save payment settings</button>':''}
        </div>
      </div>
    </div>
  `;

  drawPaymentCharts(F, daily, methods, grades);
  wirePaymentScreen(F, selected, settings, links, canEdit);
  TableUI.wire(tid, renderFinance);
}

function paymentKpi(label, value, tone){
  return `<div class="payment-kpi ${tone||''}"><span>${label}</span><b>${value}</b></div>`;
}

function renderReceivePaymentForm(rows, selected, gatewayOptions){
  return `
    <div class="field-grid">
      <div class="field"><label>Search Student</label><select id="payStudentSel">
        ${rows.map(r=>`<option value="${r.s.id}::${r.ck}" ${r.s.id===selected.s.id && r.ck===selected.ck?'selected':''}>${r.s.name} - ${r.s.admNo || 'No adm'} - ${CLASS_LABEL[r.ck].replace(/&mdash;/g,'-')}</option>`).join('')}
      </select></div>
      <div class="field"><label>Gateway</label><select id="payGatewaySel">
        ${gatewayOptions.map(g=>`<option value="${g.key}">${g.label}</option>`).join('') || '<option value="">No gateways enabled</option>'}
      </select></div>
    </div>
    <div class="student-payment-card">
      <div class="student-payment-photo">${selected.s.photo?`<img src="${selected.s.photo}">`:selected.s.name.split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase()}</div>
      <div>
        <h3>${selected.s.name}</h3>
        <div>${CLASS_LABEL[selected.ck].replace(/&mdash;/g,'-')} &middot; ${selected.s.admNo || 'No admission no'}</div>
        <div class="student-payment-metrics">
          <span>Total Fees <b>K ${selected.netCharges.toLocaleString()}</b></span>
          <span>Paid <b>K ${selected.paid.toLocaleString()}</b></span>
          <span>Balance <b>K ${selected.balance.toLocaleString()}</b></span>
        </div>
      </div>
    </div>
    <div class="field-grid">
      <div class="field"><label>Amount to pay</label><input type="number" id="payAmount" value="${Math.max(0, selected.balance) || ''}"></div>
      <div class="field"><label>Payment method</label><select id="payMethod">${PAYMENT_METHODS.map(m=>`<option>${m}</option>`).join('')}</select></div>
      <div class="field"><label>Reference number</label><input id="payReference" placeholder="Auto-filled for links"></div>
      <div class="field"><label>Remarks</label><input id="payRemarks" placeholder="Optional"></div>
    </div>
    <div class="payment-actions">
      <button class="btn sm" id="payRecordBtn">Record verified payment</button>
      <button class="btn line sm" id="payLinkBtn">Generate Payment Link</button>
      <button class="btn line sm" id="payQrBtn">Generate QR Code</button>
      <button class="btn line sm" id="payEmailBtn">Email Parent</button>
      <button class="btn line sm" id="paySmsBtn">SMS Parent</button>
    </div>
    <div class="empty-note" id="payActionNote" style="display:none;margin-top:12px;"></div>
  `;
}

function drawPaymentCharts(F, daily, methods, grades){
  new Chart(document.getElementById('chPayDaily'), {
    type:'bar',
    data:{ labels:Object.keys(daily).map(d=>d.slice(5)), datasets:[{ label:'Collected', data:Object.values(daily), backgroundColor:'#2E7D5B', borderRadius:6 }] },
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true}, x:{grid:{display:false}}}}
  });
  new Chart(document.getElementById('chPayMethods'), {
    type:'doughnut',
    data:{ labels:Object.keys(methods), datasets:[{ data:Object.values(methods), backgroundColor:['#2364AA','#2E7D5B','#F2B84B','#D95D5D','#6D5BD0','#1C9BA6','#7A4F9A','#557A46'] }] },
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{position:'bottom'}}}
  });
  new Chart(document.getElementById('chPayGrade'), {
    type:'bar',
    data:{ labels:Object.keys(grades), datasets:[{ data:Object.values(grades), backgroundColor:'#2364AA', borderRadius:6 }] },
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true}, x:{grid:{display:false}, ticks:{font:{size:9}}}}}
  });
  new Chart(document.getElementById('chPayOutstanding'), {
    type:'bar',
    data:{ labels:F.byClassOutstanding.map(r=>CLASS_LABEL[r.ck].replace(/&mdash;/g,'-')), datasets:[{ data:F.byClassOutstanding.map(r=>r.outstanding), backgroundColor:'#D95D5D', borderRadius:6 }] },
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true}, x:{grid:{display:false}, ticks:{font:{size:9}}}}}
  });
}

function wirePaymentScreen(F, selected, settings, links, canEdit){
  const studentSel = document.getElementById('payStudentSel');
  if(studentSel) studentSel.onchange = ()=>{ App.paymentStudentKey = studentSel.value; renderFinance(); };
  const gatewaySel = document.getElementById('payGatewaySel');
  const methodSel = document.getElementById('payMethod');
  if(gatewaySel && methodSel) gatewaySel.onchange = ()=>{
    const provider = PaymentService.providerByKey(gatewaySel.value);
    methodSel.value = provider.method;
    const refEl = document.getElementById('payReference');
    if(refEl && !refEl.value) refEl.value = PaymentService.newReference(provider.key);
  };
  if(gatewaySel && gatewaySel.value) gatewaySel.onchange();

  const note = document.getElementById('payActionNote');
  function showNote(text){ if(note){ note.style.display='block'; note.textContent = text; } }

  const recordBtn = document.getElementById('payRecordBtn');
  if(recordBtn) recordBtn.onclick = async ()=>{
    if(!canEdit){ alert('You do not have permission to record payments.'); return; }
    const provider = PaymentService.providerByKey(gatewaySel.value);
    const result = await recordStudentFeePayment(selected, {
      amount:document.getElementById('payAmount').value,
      method:document.getElementById('payMethod').value,
      gateway:provider.label,
      gatewayKey:provider.key,
      bank:provider.bank,
      reference:document.getElementById('payReference').value.trim(),
      note:document.getElementById('payRemarks').value.trim(),
      source:'payment-module'
    }, { print:true });
    if(!result.ok){ alert(result.error); return; }
    renderFinance();
  };

  const linkBtn = document.getElementById('payLinkBtn');
  async function createLink(){
    const provider = PaymentService.providerByKey(gatewaySel.value);
    const result = await PaymentService.createPaymentLink({
      student:selected.s,
      classKey:selected.ck,
      amount:+document.getElementById('payAmount').value || 0,
      gatewayKey:provider.key,
      reference:document.getElementById('payReference').value.trim(),
      remarks:document.getElementById('payRemarks').value.trim()
    });
    if(!result.ok){ alert(result.error); return null; }
    document.getElementById('payReference').value = result.link.reference;
    showNote('Payment link generated: ' + result.link.url);
    return result.link;
  }
  if(linkBtn) linkBtn.onclick = createLink;
  const qrBtn = document.getElementById('payQrBtn');
  if(qrBtn) qrBtn.onclick = async ()=>{
    const link = await createLink();
    if(!link) return;
    openPaymentQrModal(link);
  };
  const emailBtn = document.getElementById('payEmailBtn');
  if(emailBtn) emailBtn.onclick = async ()=>{ await logAction(`Prepared email receipt/payment link for ${selected.s.name}`); showNote('Email provider is not connected yet. The action was logged for follow-up.'); };
  const smsBtn = document.getElementById('paySmsBtn');
  if(smsBtn) smsBtn.onclick = async ()=>{ await logAction(`Prepared SMS payment link for ${selected.s.name}`); showNote('SMS provider is not connected yet. The action was logged for follow-up.'); };

  document.querySelectorAll('[data-payreceipt]').forEach(btn=>btn.onclick = ()=>{
    const p = F.paymentRows.find(x=>x.id===btn.dataset.payreceipt);
    const row = F.rows.find(r=>r.s.id===p.studentId && r.ck===p.classKey);
    if(row) printReceipt(row.s, row.ck, p.raw, row);
  });
  document.getElementById('payExportExcel').onclick = ()=> exportPayments(F.paymentRows, 'excel');
  document.getElementById('payExportPdf').onclick = ()=> exportPayments(F.paymentRows, 'pdf');
  document.getElementById('payPrint').onclick = ()=> exportPayments(F.paymentRows, 'print');

  document.querySelectorAll('[data-approvelink]').forEach(btn=> btn.onclick = async ()=>{
    const link = links.find(l=>l.id===btn.dataset.approvelink);
    const row = link && F.rows.find(r=>r.s.id===link.studentId && r.ck===link.classKey);
    if(!link || !row) return;
    if(link.status !== 'Pending'){ alert('This link is no longer pending and can\'t be approved.'); renderFinance(); return; }
    if(!confirm('Approve this payment link after confirming it with the gateway/bank statement?')) return;
    const result = await recordStudentFeePayment(row, {
      amount:link.amount, method:link.method, gateway:link.gateway, gatewayKey:link.gatewayKey,
      bank:link.bank, reference:link.reference, note:link.remarks, source:'payment-link'
    }, { print:true });
    if(!result.ok){ alert(result.error); return; }
    link.status = 'Successful';
    link.paidAt = Date.now();
    link.approvedAt = Date.now();
    link.approvedBy = (App.session && App.session.name) || 'System';
    link.receiptNo = result.payment.receiptNo;
    paymentLinkAudit(link, 'Approved', `Receipt #${result.payment.receiptNo}`);
    await DB.set(`paymentLinks:${App.currentTermId}`, links);
    await logAction(`Approved payment link ${link.reference} for ${link.studentName} (receipt #${result.payment.receiptNo})`);
    renderFinance();
  });

  document.querySelectorAll('[data-resendlink]').forEach(btn=> btn.onclick = async ()=>{
    const link = links.find(l=>l.id===btn.dataset.resendlink);
    if(!link) return;
    if(link.status !== 'Pending'){ alert('Only pending links can be resent.'); renderFinance(); return; }
    link.resendCount = (link.resendCount || 0) + 1;
    link.lastResentAt = Date.now();
    link.lastResentBy = (App.session && App.session.name) || 'System';
    paymentLinkAudit(link, 'Resent', link.url || '');
    await DB.set(`paymentLinks:${App.currentTermId}`, links);
    await logAction(`Resent payment link ${link.reference} for ${link.studentName}`);
    alert('Payment link resend has been logged.');
    renderFinance();
  });

  document.querySelectorAll('[data-cancellink]').forEach(btn=> btn.onclick = async ()=>{
    const link = links.find(l=>l.id===btn.dataset.cancellink);
    if(!link) return;
    if(link.status !== 'Pending'){ alert('This link is no longer pending and can\'t be cancelled.'); renderFinance(); return; }
    const reason = prompt(`Cancel payment link ${link.reference} for ${link.studentName} (K ${(+link.amount).toLocaleString()})?\n\nEnter a reason for cancelling (required):`);
    if(reason === null) return; // user dismissed the prompt
    if(!reason.trim()){ alert('A reason is required to cancel a payment link.'); return; }
    if(!confirm('This permanently deactivates the link — it can no longer be paid or reused. Continue?')) return;
    link.status = 'Cancelled';
    link.cancelledAt = Date.now();
    link.cancelledBy = (App.session && App.session.name) || 'System';
    link.cancelReason = reason.trim();
    paymentLinkAudit(link, 'Cancelled', reason.trim());
    await DB.set(`paymentLinks:${App.currentTermId}`, links);
    await logAction(`Cancelled payment link ${link.reference} for ${link.studentName} (K ${(+link.amount).toLocaleString()}) — ${reason.trim()}`);
    renderFinance();
  });

  const saveBtn = document.getElementById('paySettingsSave');
  if(saveBtn) saveBtn.onclick = async ()=>{
    document.querySelectorAll('.payGatewayToggle').forEach(cb=> settings.gateways[cb.dataset.gateway].enabled = cb.checked);
    settings.receiptPrefix = document.getElementById('payReceiptPrefix').value.trim() || 'RCPT';
    settings.smsProvider.name = document.getElementById('paySmsProvider').value.trim();
    settings.emailProvider.replyTo = document.getElementById('payEmailReply').value.trim();
    await PaymentService.saveSettings(settings);
    renderFinance();
  };
}

function exportPayments(rows, type){
  const headers = ['Receipt No','Student Name','Admission No','Amount','Payment Method','Bank','Gateway','Reference','Status','Date'];
  const data = rows.map(p=>[p.receiptNo, p.studentName, p.admNo, p.amount, p.method, p.bank, p.gateway, p.reference, p.status, p.date]);
  const file = `Payment_Transactions_${currentTermName().replace(/\s+/g,'_')}`;
  if(type === 'excel') return Export.toExcel(headers, data, file, 'Payments');
  if(type === 'pdf') return Export.toPDF(`Payment Transactions - ${currentTermName()}`, headers, data, file);
  Export.printSection(`<h1>Payment Transactions</h1><div class="meta">${SETTINGS.schoolName} — ${currentTermName()}</div>
    <table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${data.map(r=>`<tr>${r.map(c=>`<td>${c || '—'}</td>`).join('')}</tr>`).join('')}</tbody></table>`, 'Payment Transactions', 'landscape');
}

function openPaymentQrModal(link){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Payment QR</h3><div class="sub">${link.studentName} &middot; ${link.reference}</div></div><button class="modal-close" id="qrClose">&times;</button></div>
    <div class="modal-body">
      <div class="payment-qr-box">
        <div class="qr-pattern" aria-label="QR placeholder">${link.reference.split('').slice(0,36).map((c,i)=>`<span style="opacity:${((c.charCodeAt(0)+i)%3) === 0 ? .35 : 1}"></span>`).join('')}</div>
        <div>
          <b>K ${(+link.amount).toLocaleString()} via ${link.gateway}</b>
          <div style="font-size:12px;color:var(--ink-soft);margin-top:4px;word-break:break-all;">${link.url}</div>
        </div>
      </div>
      <div class="empty-note" style="margin-top:12px;">Use this payload for parent payment until a production QR library/provider webhook is connected.</div>
      <div class="modal-actions"><button class="btn sm" id="qrPrint">Print</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('qrClose').onclick = closeModal;
  document.getElementById('qrPrint').onclick = ()=> Export.printSection(`<h1>Payment QR</h1><p>${link.studentName} - K ${link.amount}</p><p>${link.url}</p>`, 'Payment QR', 'portrait');
}

function renderFinStructures(body, F, canEdit){
  const ck = App.currentClass && CLASS_ORDER.includes(App.currentClass) ? App.currentClass : CLASS_ORDER[0];
  const key = feeKey(App.currentTermId, ck);
  const list = F.structures[key] || [];
  const total = list.reduce((a,f)=>a+(+f.amount||0),0);
  const section = feeSectionForClass(ck);
  ensureDefaultFeeStructures();
  const hasDefault = section && SETTINGS.defaultFeeStructures[section].length;
  body.innerHTML = `
    <div class="class-strip">${groupChips(ck, {hideExam:true})}</div>
    <div class="panel">
      <div class="page-head" style="margin-bottom:0;padding-bottom:10px;">
        <div><h2 style="margin:0;">${CLASS_LABEL[ck].replace(/&mdash;/g,'-')} fee structure &mdash; ${currentTermName()}</h2></div>
        ${canEdit? `<div class="head-actions">
          <button class="btn line sm" id="reuseFeeBtn">Reuse Fee Structure</button>
          ${hasDefault? `<button class="btn line sm" id="applyDefaultFeeBtn">Apply Default (${feeSectionLabel(section)})</button>`:''}
        </div>` : ''}
      </div>
      <div class="panel-sub">Applies to every pupil enrolled in this class this term. Use Waivers on the Student Fee Ledger tab for individual exemptions (e.g. a pupil who doesn't board or use transport). ${canEdit?'':'Editing fee structures is restricted to Super Administrator, Administrator, Accountant and Bursar.'}</div>
      <div class="table-wrap"><table>
        <thead><tr><th class="sn-th">SN</th><th class="left">Category</th><th>Amount (K)</th><th></th></tr></thead>
        <tbody>${list.map((f,i)=>`<tr><td class="sn-cell">${i+1}</td><td class="left">${f.category}</td><td class="num">${(+f.amount).toLocaleString()}</td>
          <td>${canEdit? `<button class="del-col-btn" data-delfee="${f.id}">Remove</button>`:''}</td></tr>`).join('') || `<tr><td colspan="4" style="text-align:center;padding:16px;color:var(--ink-soft);">No fee categories set for this class yet.</td></tr>`}</tbody>
        <tfoot><tr style="font-weight:700;background:#F3E9D3;"><td></td><td class="left">Total per pupil</td><td class="num">K ${total.toLocaleString()}</td><td></td></tr></tfoot>
      </table></div>
      ${canEdit? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
        <select id="feCategory" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;">
          <option>Tuition</option><option>Boarding</option><option>Transport</option><option>Examination</option>
          <option>Uniform</option><option>Books</option><option>PTA</option><option>Other</option>
        </select>
        <input type="number" id="feAmount" placeholder="Amount (K)" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;width:150px;">
        <button class="btn sm" id="feAddBtn">+ Add category</button>
      </div>` : ''}
    </div>
  `;
  wireClassChips(renderFinance);
  if(!canEdit) return;
  document.getElementById('feAddBtn').onclick = async ()=>{
    const category = document.getElementById('feCategory').value;
    const amount = +document.getElementById('feAmount').value;
    if(!amount){ alert('Enter an amount.'); return; }
    F.structures[key] = F.structures[key] || [];
    F.structures[key].push({id: uid(), category, amount});
    await DB.set('feeStructures', F.structures);
    await logAction(`Added ${category} fee (K ${amount}) to ${CLASS_LABEL[ck]} for ${currentTermName()}`);
    renderFinance();
  };
  document.querySelectorAll('[data-delfee]').forEach(btn=> btn.addEventListener('click', async ()=>{
    F.structures[key] = (F.structures[key]||[]).filter(f=>f.id!==btn.dataset.delfee);
    await DB.set('feeStructures', F.structures);
    renderFinance();
  }));
  document.getElementById('reuseFeeBtn').onclick = ()=> openReuseFeeStructureModal(F, ck);
  const applyDefaultBtn = document.getElementById('applyDefaultFeeBtn');
  if(applyDefaultBtn) applyDefaultBtn.onclick = async ()=>{
    const src = SETTINGS.defaultFeeStructures[section];
    const overwrite = list.length ? confirm(`${CLASS_LABEL[ck].replace(/&mdash;/g,'-')} already has ${list.length} fee categor${list.length===1?'y':'ies'} set for ${currentTermName()}. Applying the ${feeSectionLabel(section)} default will replace them. Continue?`) : confirm(`Apply the ${feeSectionLabel(section)} default fee structure (${src.length} categor${src.length===1?'y':'ies'}) to ${CLASS_LABEL[ck].replace(/&mdash;/g,'-')} for ${currentTermName()}?`);
    if(!overwrite) return;
    F.structures[key] = src.map(f=> ({ id: uid(), category: f.category, amount: f.amount }));
    await DB.set('feeStructures', F.structures);
    await logAction(`Applied ${feeSectionLabel(section)} default fee structure to ${CLASS_LABEL[ck]} for ${currentTermName()}`);
    renderFinance();
  };
}

function openReuseFeeStructureModal(F, currentCk){
  const sourceKey = ()=> feeKey(document.getElementById('rfSrcTerm').value, document.getElementById('rfSrcClass').value);
  document.getElementById('modalCard').className = 'modal wide';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Reuse Fee Structure</h3><div class="sub">Copy an existing fee structure to another class, term or academic year (terms are named per academic year, e.g. "Term 1 - 2026").</div></div><button class="modal-close" id="rfClose">&times;</button></div>
    <div class="modal-body">
      <div class="panel-sub" style="margin-top:0;">Copy from</div>
      <div class="field-grid">
        <div class="field"><label>Term</label><select id="rfSrcTerm">${App.terms.map(t=>`<option value="${t.id}" ${t.id===App.currentTermId?'selected':''}>${t.name}</option>`).join('')}</select></div>
        <div class="field"><label>Class</label><select id="rfSrcClass">${CLASS_ORDER.map(c=>`<option value="${c}" ${c===currentCk?'selected':''}>${CLASS_LABEL[c].replace(/&mdash;/g,'-')}</option>`).join('')}</select></div>
      </div>
      <div id="rfSrcPreview" style="margin:10px 0;font-size:12.5px;color:var(--ink-soft);"></div>
      <div class="panel-sub">Copy to</div>
      <div class="field" style="margin-bottom:10px;"><label>Target term</label><select id="rfTgtTerm">${App.terms.map(t=>`<option value="${t.id}" ${t.id===App.currentTermId?'selected':''}>${t.name}</option>`).join('')}</select></div>
      <div class="field"><label>Target class(es)</label>
        <div id="rfTgtClasses" style="display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:6px;">
          ${CLASS_ORDER.map(c=>`<label style="font-size:12.5px;display:inline-flex;align-items:center;gap:5px;"><input type="checkbox" data-rftgt="${c}"> ${CLASS_LABEL[c].replace(/&mdash;/g,'-')}</label>`).join('')}
        </div>
      </div>
      <div class="empty-note" style="margin-top:12px;">&#8505;&nbsp; Existing fee categories in a target class/term will be replaced by the copied structure. You'll be asked to confirm before anything is saved.</div>
      <div class="modal-actions">
        <button class="btn line sm" id="rfCancel">Cancel</button>
        <button class="btn sm" id="rfApply">Copy to selected</button>
      </div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('rfClose').onclick = closeModal;
  document.getElementById('rfCancel').onclick = closeModal;

  function paintPreview(){
    const list = F.structures[sourceKey()] || [];
    const total = list.reduce((a,f)=>a+(+f.amount||0),0);
    document.getElementById('rfSrcPreview').innerHTML = list.length
      ? `${list.length} categor${list.length===1?'y':'ies'} &middot; ${list.map(f=>`${f.category} (K ${(+f.amount).toLocaleString()})`).join(', ')} &middot; Total K ${total.toLocaleString()}`
      : `<span style="color:var(--bad);">This class/term combination has no fee structure to copy.</span>`;
  }
  optionalChangeTarget('rfSrcTerm').onchange = paintPreview;
  optionalChangeTarget('rfSrcClass').onchange = paintPreview;
  paintPreview();

  document.getElementById('rfApply').onclick = async ()=>{
    const srcTermId = document.getElementById('rfSrcTerm').value;
    const srcCk = document.getElementById('rfSrcClass').value;
    const srcList = F.structures[feeKey(srcTermId, srcCk)] || [];
    if(!srcList.length){ alert('The selected source class/term has no fee structure to copy.'); return; }
    const tgtTermId = document.getElementById('rfTgtTerm').value;
    const tgtClasses = Array.from(document.querySelectorAll('[data-rftgt]:checked')).map(cb=>cb.dataset.rftgt);
    if(!tgtClasses.length){ alert('Tick at least one target class.'); return; }
    const tgtTermName = App.terms.find(t=>t.id===tgtTermId)?.name || tgtTermId;
    const overwritten = tgtClasses.filter(c=> (F.structures[feeKey(tgtTermId, c)]||[]).length);
    const summary = `Copy ${srcList.length} fee categor${srcList.length===1?'y':'ies'} from ${CLASS_LABEL[srcCk].replace(/&mdash;/g,'-')} (${App.terms.find(t=>t.id===srcTermId)?.name||srcTermId}) to ${tgtClasses.length} class(es) for ${tgtTermName}?`
      + (overwritten.length ? `\n\nThis will REPLACE the existing fee structure already set for: ${overwritten.map(c=>CLASS_LABEL[c].replace(/&mdash;/g,'-')).join(', ')}.` : '');
    if(!confirm(summary)) return;
    tgtClasses.forEach(c=>{
      F.structures[feeKey(tgtTermId, c)] = srcList.map(f=> ({ id: uid(), category: f.category, amount: f.amount }));
    });
    await DB.set('feeStructures', F.structures);
    await logAction(`Reused fee structure from ${CLASS_LABEL[srcCk]} (${App.terms.find(t=>t.id===srcTermId)?.name||srcTermId}) into ${tgtClasses.length} class(es) for ${tgtTermName}`);
    closeModal();
    renderFinance();
  };
}

function renderFinLedgerLegacy(body, F, canEdit){
  const tid = 'finLedgerTable';
  const st = TableUI.state(tid, {pageSize:20});
  const filtered = TableUI.filterSort(F.rows, st, {searchFields:[x=>x.s.name, x=>x.s.admNo]});
  const pg = TableUI.paginate(filtered, st);
  body.innerHTML = `
    <div class="panel">
      ${TableUI.toolbarHtml(tid, {placeholder:'Search pupil name or admission no…'})}
      <div class="table-wrap freeze-col"><table>
        <thead><tr><th class="sn-th">SN</th>${TableUI.sortTh(tid,x=>x.s.name,'Pupil',{cls:'left freeze-name'})}<th class="left">Class</th><th>Charges</th><th>Paid</th><th>Adjustments</th><th>Balance</th><th>Status</th><th></th></tr></thead>
        <tbody>${pg.pageRows.map((r,i)=>`<tr>
          <td class="sn-cell">${TableUI.serial(pg,i)}</td><td class="name-cell freeze-name">${r.s.name}</td><td class="left">${CLASS_LABEL[r.ck].replace(/&mdash;/g,'-')}</td>
          <td class="num">K ${r.netCharges.toLocaleString()}</td><td class="num">K ${r.paid.toLocaleString()}</td>
          <td class="num">${(r.discounts||r.penalties)? `-${r.discounts.toLocaleString()} / +${r.penalties.toLocaleString()}` : '—'}</td>
          <td class="num" style="font-weight:700;color:${r.balance>0?'var(--bad)':'var(--good)'};">K ${r.balance.toLocaleString()}</td>
          <td><span class="badge grade-${r.balance<=0?'A':r.paid>0?'Bplus':'dash'}">${r.balance<=0?'Paid':r.paid>0?'Partial':'Owing'}</span></td>
          <td>${canEdit? `<button class="edit-col-btn" data-recordpay="${r.s.id}::${r.ck}">Payment</button> <button class="edit-col-btn" data-adjust="${r.s.id}::${r.ck}">Adjust</button>`:''} <button class="edit-col-btn" data-statement="${r.s.id}::${r.ck}">Statement</button></td>
        </tr>`).join('') || `<tr><td colspan="9" style="text-align:center;padding:16px;color:var(--ink-soft);">No pupils found.</td></tr>`}</tbody>
      </table></div>
      ${TableUI.paginationHtml(tid, pg)}
    </div>
  `;
  TableUI.wire(tid, renderFinance);
  document.querySelectorAll('[data-recordpay]').forEach(btn=> btn.addEventListener('click', ()=>{
    const [sid, ck] = btn.dataset.recordpay.split('::');
    const row = F.rows.find(r=>r.s.id===sid && r.ck===ck);
    openRecordPaymentModal(row);
  }));
  document.querySelectorAll('[data-adjust]').forEach(btn=> btn.addEventListener('click', ()=>{
    const [sid, ck] = btn.dataset.adjust.split('::');
    const row = F.rows.find(r=>r.s.id===sid && r.ck===ck);
    openAdjustmentModal(row);
  }));
  document.querySelectorAll('[data-statement]').forEach(btn=> btn.addEventListener('click', ()=>{
    const [sid, ck] = btn.dataset.statement.split('::');
    const row = F.rows.find(r=>r.s.id===sid && r.ck===ck);
    printStatement(row);
  }));
}

function renderFinLedger(body, F, canEdit){
  const tid = 'finLedgerTable';
  const st = TableUI.state(tid, {pageSize:20});
  const filtered = TableUI.filterSort(F.rows, st, {searchFields:[x=>x.s.name, x=>x.s.admNo]});
  const pg = TableUI.paginate(filtered, st);
  body.innerHTML = `
    <div class="panel">
      ${TableUI.toolbarHtml(tid, {placeholder:'Search pupil name or admission no...'})}
      <div class="head-actions" style="justify-content:flex-end;margin:8px 0 10px;">
        <button class="btn line sm" id="finStmtPreviewSelected">Preview selected</button>
        <button class="btn line sm" id="finStmtPrintSelected">Print selected</button>
        <button class="btn line sm" id="finStmtPreviewAll">Preview all</button>
        <button class="btn line sm" id="finStmtPrintAll">Print all</button>
      </div>
      <div class="table-wrap freeze-col"><table>
        <thead><tr><th class="sn-th">SN</th><th><input type="checkbox" id="finStmtSelectPage"></th>${TableUI.sortTh(tid,x=>x.s.name,'Pupil',{cls:'left freeze-name'})}<th class="left">Class</th><th>Charges</th><th>Paid</th><th>Adjustments</th><th>Balance</th><th>Status</th><th></th></tr></thead>
        <tbody>${pg.pageRows.map((r,i)=>`<tr>
          <td class="sn-cell">${TableUI.serial(pg,i)}</td><td><input type="checkbox" class="finStmtSelect" value="${r.s.id}::${r.ck}"></td>
          <td class="name-cell freeze-name">${r.s.name}</td><td class="left">${CLASS_LABEL[r.ck].replace(/&mdash;/g,'-')}</td>
          <td class="num">K ${r.netCharges.toLocaleString()}</td><td class="num">K ${r.paid.toLocaleString()}</td>
          <td class="num">${(r.discounts||r.penalties)? `-${r.discounts.toLocaleString()} / +${r.penalties.toLocaleString()}` : '-'}</td>
          <td class="num" style="font-weight:700;color:${r.balance>0?'var(--bad)':'var(--good)'};">K ${r.balance.toLocaleString()}</td>
          <td><span class="badge grade-${r.balance<=0?'A':r.paid>0?'Bplus':'dash'}">${r.balance<=0?'Paid':r.paid>0?'Partial':'Owing'}</span></td>
          <td>${canEdit? `<button class="edit-col-btn" data-recordpay="${r.s.id}::${r.ck}">Payment</button> <button class="edit-col-btn" data-adjust="${r.s.id}::${r.ck}">Adjust</button>`:''} <button class="edit-col-btn" data-statement="${r.s.id}::${r.ck}">Statement</button></td>
        </tr>`).join('') || `<tr><td colspan="10" style="text-align:center;padding:16px;color:var(--ink-soft);">No pupils found.</td></tr>`}</tbody>
      </table></div>
      ${TableUI.paginationHtml(tid, pg)}
    </div>
  `;
  TableUI.wire(tid, renderFinance);
  document.querySelectorAll('[data-recordpay]').forEach(btn=> btn.addEventListener('click', ()=>{
    const [sid, ck] = btn.dataset.recordpay.split('::');
    const row = F.rows.find(r=>r.s.id===sid && r.ck===ck);
    openRecordPaymentModal(row);
  }));
  document.querySelectorAll('[data-adjust]').forEach(btn=> btn.addEventListener('click', ()=>{
    const [sid, ck] = btn.dataset.adjust.split('::');
    const row = F.rows.find(r=>r.s.id===sid && r.ck===ck);
    openAdjustmentModal(row);
  }));
  document.querySelectorAll('[data-statement]').forEach(btn=> btn.addEventListener('click', ()=>{
    const [sid, ck] = btn.dataset.statement.split('::');
    const row = F.rows.find(r=>r.s.id===sid && r.ck===ck);
    printStatement(row);
  }));
  const selectPage = document.getElementById('finStmtSelectPage');
  if(selectPage) selectPage.onchange = ()=> document.querySelectorAll('.finStmtSelect').forEach(cb=>cb.checked = selectPage.checked);
  function selectedStatementRows(){
    return Array.from(document.querySelectorAll('.finStmtSelect:checked')).map(cb=>{
      const [sid, ck] = cb.value.split('::');
      return F.rows.find(r=>r.s.id===sid && r.ck===ck);
    }).filter(Boolean);
  }
  document.getElementById('finStmtPreviewSelected').onclick = ()=>{
    const rows = selectedStatementRows();
    if(!rows.length){ alert('Select at least one statement to preview.'); return; }
    previewFeeStatements(rows, 'Selected Fee Statements');
  };
  document.getElementById('finStmtPrintSelected').onclick = ()=>{
    const rows = selectedStatementRows();
    if(!rows.length){ alert('Select at least one statement to print.'); return; }
    printFeeStatements(rows, 'Selected Fee Statements');
  };
  document.getElementById('finStmtPreviewAll').onclick = ()=> previewFeeStatements(F.rows, 'All Fee Statements');
  document.getElementById('finStmtPrintAll').onclick = ()=> printFeeStatements(F.rows, 'All Fee Statements');
}

async function findExistingPaymentReference(reference){
  const ref = (reference || '').trim().toLowerCase();
  if(!ref) return null;
  for(const ck of CLASS_ORDER){
    const ledger = await DB.get(`feeLedger:${App.currentTermId}:${ck}`, {});
    for(const sid of Object.keys(ledger)){
      const found = ((ledger[sid] && ledger[sid].payments) || []).find(p=>
        String(p.reference || p.gatewayTransactionId || '').trim().toLowerCase() === ref
      );
      if(found) return found;
    }
  }
  return null;
}

async function recordStudentFeePayment(row, input, opts){
  opts = opts || {};
  const amount = +input.amount;
  if(!row) return { ok:false, error:'Choose a student first.' };
  if(!amount || amount<=0) return { ok:false, error:'Enter a valid amount.' };
  if(input.reference){
    const duplicate = await findExistingPaymentReference(input.reference);
    if(duplicate) return { ok:false, error:'That payment reference is already recorded. Duplicate transactions are blocked.' };
  }

  const ledgerKey = `feeLedger:${App.currentTermId}:${row.ck}`;
  const ledger = await DB.get(ledgerKey, {});
  ledger[row.s.id] = ledger[row.s.id] || { payments:[], adjustments:[] };
  const receiptNo = await nextReceiptNo();
  const payment = {
    id: uid(),
    date: input.date || new Date().toISOString().slice(0,10),
    amount,
    method: input.method || 'Cash',
    bank: input.bank || '',
    gateway: input.gateway || 'Manual',
    gatewayKey: input.gatewayKey || '',
    reference: (input.reference || '').trim(),
    status: input.status || 'Successful',
    verificationStatus: input.verificationStatus || 'Verified',
    verificationDate: input.verificationDate || new Date().toISOString(),
    note: (input.note || '').trim(),
    receiptNo,
    recordedBy: (App.session && App.session.name) || 'System'
  };
  ledger[row.s.id].payments.push(payment);
  await DB.set(ledgerKey, ledger);

  const bankAccounts = await DB.get('bankAccounts', []);
  const accounts = await getChartOfAccounts();
  const assetCode = accountAssetCodeForMethod(payment.method, null, bankAccounts);
  const incomeCode = accountCodeByName(accounts, 'Tuition & Fees') || '4000';
  await postJournalEntry(App.currentTermId, {
    date: payment.date,
    description: `Fee payment — ${row.s.name} (receipt #${receiptNo})`,
    lines: [{account: assetCode, debit: amount, credit: 0}, {account: incomeCode, debit: 0, credit: amount}],
    createdBy: payment.recordedBy,
    source: input.source || 'fee-payment'
  });
  await logAction(`Recorded K ${amount} payment from ${row.s.name} (receipt #${receiptNo})`);
  if(opts.print) printReceipt(row.s, row.ck, payment, row);
  return { ok:true, payment };
}

function openRecordPaymentModal(row){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Record payment</h3><div class="sub">${row.s.name} &middot; ${CLASS_LABEL[row.ck].replace(/&mdash;/g,'-')} &middot; Balance: K ${row.balance.toLocaleString()}</div></div><button class="modal-close" id="rpClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Amount (K)</label><input type="number" id="rpAmount"></div>
        <div class="field"><label>Payment method</label><select id="rpMethod">${PAYMENT_METHODS.map(m=>`<option>${m}</option>`).join('')}</select></div>
        <div class="field"><label>Date</label><input type="date" id="rpDate" value="${new Date().toISOString().slice(0,10)}"></div>
        <div class="field"><label>Gateway / bank</label><input type="text" id="rpGateway" placeholder="Manual, Zanaco, Airtel Money..."></div>
        <div class="field"><label>Reference number</label><input type="text" id="rpReference" placeholder="Optional but recommended"></div>
        <div class="field"><label>Bank</label><input type="text" id="rpBank" placeholder="Optional"></div>
      </div>
      <div class="field" style="margin:14px 0;"><label>Note (optional)</label><input type="text" id="rpNote"></div>
      <div class="modal-actions">
        <button class="btn line sm" id="rpCancel">Cancel</button>
        <button class="btn sm" id="rpSave">Save &amp; print receipt</button>
      </div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('rpClose').onclick = closeModal;
  document.getElementById('rpCancel').onclick = closeModal;
  document.getElementById('rpSave').onclick = async ()=>{
    const result = await recordStudentFeePayment(row, {
      amount: document.getElementById('rpAmount').value,
      method: document.getElementById('rpMethod').value,
      date: document.getElementById('rpDate').value,
      gateway: document.getElementById('rpGateway').value.trim() || 'Manual',
      reference: document.getElementById('rpReference').value.trim(),
      bank: document.getElementById('rpBank').value.trim(),
      note: document.getElementById('rpNote').value.trim()
    }, { print:true });
    if(!result.ok){ alert(result.error); return; }
    closeModal();
    renderFinance();
  };
}

function openAdjustmentModal(row){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Add adjustment</h3><div class="sub">${row.s.name} &middot; ${CLASS_LABEL[row.ck].replace(/&mdash;/g,'-')}</div></div><button class="modal-close" id="adjClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Type</label><select id="adjType"><option value="discount">Discount</option><option value="waiver">Fee Waiver</option><option value="scholarship">Scholarship</option><option value="penalty">Penalty</option></select></div>
        <div class="field"><label>Amount (K)</label><input type="number" id="adjAmount"></div>
      </div>
      <div class="field" style="margin:14px 0;"><label>Reason</label><input type="text" id="adjReason" placeholder="Required"></div>
      <div class="empty-note">&#8505;&nbsp; Discount/Waiver/Scholarship reduce this pupil's balance; Penalty increases it. This doesn't post to the General Ledger &mdash; since fees aren't billed as formal receivables here (cash-basis), an adjustment has no cash movement of its own to record. Credit/Debit note documents aren't generated separately; this entry is itself the record.</div>
      <div class="modal-actions">
        <button class="btn line sm" id="adjCancel">Cancel</button>
        <button class="btn sm" id="adjSave">Save</button>
      </div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('adjClose').onclick = closeModal;
  document.getElementById('adjCancel').onclick = closeModal;
  document.getElementById('adjSave').onclick = async ()=>{
    const amount = +document.getElementById('adjAmount').value;
    const reason = document.getElementById('adjReason').value.trim();
    if(!amount || amount<=0){ alert('Enter a valid amount.'); return; }
    if(!reason){ alert('A reason is required.'); return; }
    const ledgerKey = `feeLedger:${App.currentTermId}:${row.ck}`;
    const ledger = await DB.get(ledgerKey, {});
    ledger[row.s.id] = ledger[row.s.id] || { payments:[], adjustments:[] };
    const type = document.getElementById('adjType').value;
    ledger[row.s.id].adjustments.push({ id: uid(), date: new Date().toISOString().slice(0,10), type, amount, reason, recordedBy: App.session.name });
    await DB.set(ledgerKey, ledger);
    await logAction(`Added ${type} of K ${amount} for ${row.s.name} — ${reason}`);
    closeModal(); renderFinance();
  };
}

function printReceipt(student, ck, payment){
  const html = `<div style="max-width:420px;margin:0 auto;border:1px solid #ccc;padding:20px;">
    <h2 style="text-align:center;margin:0 0 4px;">${SETTINGS.schoolName}</h2>
    <div style="text-align:center;font-size:11px;color:#555;margin-bottom:14px;">${SETTINGS.address||''}</div>
    <h3 style="text-align:center;">Official Receipt</h3>
    <table style="width:100%;font-size:13px;"><tbody>
      <tr><td>Receipt No.</td><td style="text-align:right;font-weight:700;">#${payment.receiptNo}</td></tr>
      <tr><td>Date</td><td style="text-align:right;">${fmtDate(payment.date)}</td></tr>
      <tr><td>Pupil</td><td style="text-align:right;">${student.name} (${student.admNo||'—'})</td></tr>
      <tr><td>Class</td><td style="text-align:right;">${CLASS_LABEL[ck].replace(/&mdash;/g,'-')}</td></tr>
      <tr><td>Amount</td><td style="text-align:right;font-weight:700;">K ${(+payment.amount).toLocaleString()}</td></tr>
      <tr><td>Method</td><td style="text-align:right;">${payment.method}</td></tr>
      ${payment.note? `<tr><td>Note</td><td style="text-align:right;">${payment.note}</td></tr>`:''}
      <tr><td>Received by</td><td style="text-align:right;">${payment.recordedBy}</td></tr>
    </tbody></table>
  </div>`;
  Export.printSection(html, `Receipt #${payment.receiptNo}`, 'portrait');
}

function printStatementLegacy(row){
  const html = `<h1>Fee Statement</h1><div class="meta">${SETTINGS.schoolName} &mdash; ${currentTermName()}</div>
    <h2>${row.s.name} (${row.s.admNo||'—'}) &mdash; ${CLASS_LABEL[row.ck].replace(/&mdash;/g,'-')}</h2>
    <table><thead><tr><th class="left">Item</th><th>Amount (K)</th></tr></thead><tbody>
      <tr><td class="left">Total Charges</td><td>${row.totalCharges.toLocaleString()}</td></tr>
      <tr><td class="left">Discounts / Waivers / Scholarships</td><td>-${row.discounts.toLocaleString()}</td></tr>
      <tr><td class="left">Penalties</td><td>+${row.penalties.toLocaleString()}</td></tr>
      <tr><td class="left">Net Charges</td><td>${row.netCharges.toLocaleString()}</td></tr>
      <tr><td class="left">Total Paid</td><td>${row.paid.toLocaleString()}</td></tr>
      <tr style="font-weight:700;"><td class="left">Balance</td><td>${row.balance.toLocaleString()}</td></tr>
    </tbody></table>`;
  Export.printSection(html, `Statement - ${row.s.name}`, 'portrait');
}

function feeStatementHtml(row){
  if(!row) return '';
  return `<section style="break-after:page;margin-bottom:18px;">
    <h1>Fee Statement</h1><div class="meta">${SETTINGS.schoolName} - ${currentTermName()}</div>
    <h2 style="font-size:13px;margin:0 0 8px;">${financeReportSafe(row.s.name)} (${financeReportSafe(row.s.admNo||'-')}) - ${financeReportSafe(CLASS_LABEL[row.ck].replace(/&mdash;/g,'-'))}</h2>
    <table><thead><tr><th class="left">Item</th><th>Amount (K)</th></tr></thead><tbody>
      <tr><td class="left">Total Charges</td><td>${row.totalCharges.toLocaleString()}</td></tr>
      <tr><td class="left">Discounts / Waivers / Scholarships</td><td>-${row.discounts.toLocaleString()}</td></tr>
      <tr><td class="left">Penalties</td><td>+${row.penalties.toLocaleString()}</td></tr>
      <tr><td class="left">Net Charges</td><td>${row.netCharges.toLocaleString()}</td></tr>
      <tr><td class="left">Total Paid</td><td>${row.paid.toLocaleString()}</td></tr>
      <tr style="font-weight:700;"><td class="left">Balance</td><td>${row.balance.toLocaleString()}</td></tr>
    </tbody></table>
  </section>`;
}

function feeStatementsHtml(rows){
  return (rows || []).map(feeStatementHtml).join('');
}

function printFeeStatements(rows, title){
  if(!rows || !rows.length){ alert('No statements to print.'); return; }
  Export.printSection(feeStatementsHtml(rows), `${title || 'Fee Statements'} - ${currentTermName()}`, 'portrait');
}

function previewFeeStatements(rows, title){
  if(!rows || !rows.length){ alert('No statements to preview.'); return; }
  financePreviewSection(feeStatementsHtml(rows), `${title || 'Fee Statements'} - ${currentTermName()}`, 'portrait');
}

function printStatement(row){
  printFeeStatements([row], `Statement - ${row && row.s ? row.s.name : ''}`);
}

function renderFinTransactions(body, F, canEdit){
  const tid = 'finTxnTable';
  const st = TableUI.state(tid, {pageSize:20});
  const withIdx = F.txns.map((t,i)=>({t,i}));
  const filtered = TableUI.filterSort(withIdx, st, {searchFields:[x=>x.t.category, x=>x.t.description]});
  const pg = TableUI.paginate(filtered, st);
  body.innerHTML = `
    <div class="page-head"><div><h2 style="margin:0;">Income &amp; Expenditure log</h2></div>
      ${canEdit? `<div class="head-actions"><button class="btn sm" id="txnAddBtn">+ Add entry</button></div>`:''}</div>
    <div class="panel">
      ${TableUI.toolbarHtml(tid, {placeholder:'Search category or description…'})}
      <div class="table-wrap"><table>
        <thead><tr><th class="sn-th">SN</th><th>Date</th><th>Type</th><th class="left">Category</th><th class="left">Description</th><th>Amount (K)</th><th>Recorded by</th><th></th></tr></thead>
        <tbody>${pg.pageRows.map(({t,i})=>`<tr>
          <td class="sn-cell">${i+1}</td><td class="num">${fmtDate(t.date)}</td>
          <td><span class="badge grade-${t.type==='income'?'A':'dash'}">${t.type==='income'?'Income':'Expense'}</span></td>
          <td class="left">${t.category}</td><td class="left">${t.description||'—'}</td>
          <td class="num">K ${(+t.amount).toLocaleString()}</td><td class="num">${t.recordedBy||'—'}</td>
          <td>${canEdit? `<button class="del-col-btn" data-deltxn="${t.id}">Remove</button>`:''}</td>
        </tr>`).join('') || `<tr><td colspan="8" style="text-align:center;padding:16px;color:var(--ink-soft);">No transactions recorded yet.</td></tr>`}</tbody>
      </table></div>
      ${TableUI.paginationHtml(tid, pg)}
    </div>
  `;
  TableUI.wire(tid, renderFinance);
  if(!canEdit) return;
  document.getElementById('txnAddBtn').onclick = ()=> openTransactionModal();
  document.querySelectorAll('[data-deltxn]').forEach(btn=> btn.addEventListener('click', async ()=>{
    const updated = F.txns.filter(t=>t.id!==btn.dataset.deltxn);
    await DB.set(`financeTransactions:${App.currentTermId}`, updated);
    await logAction('Removed a finance transaction');
    renderFinance();
  }));
}

function openTransactionModal(){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Add income / expense entry</h3></div><button class="modal-close" id="txClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Type</label><select id="txType"><option value="income">Income</option><option value="expense">Expense</option></select></div>
        <div class="field"><label>Category</label><select id="txCategory"></select></div>
        <div class="field"><label>Amount (K)</label><input type="number" id="txAmount"></div>
        <div class="field"><label>Date</label><input type="date" id="txDate" value="${new Date().toISOString().slice(0,10)}"></div>
        <div class="field"><label>Paid via / received via</label><select id="txMethod">${PAYMENT_METHODS.map(m=>`<option>${m}</option>`).join('')}</select></div>
      </div>
      <div class="field" style="margin:14px 0;"><label>Description (optional)</label><input type="text" id="txDesc"></div>
      <div class="modal-actions">
        <button class="btn line sm" id="txCancel">Cancel</button>
        <button class="btn sm" id="txSave">Save</button>
      </div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  const typeSel = document.getElementById('txType'), catSel = document.getElementById('txCategory');
  const manualIncomeCategories = INCOME_CATEGORIES.filter(c=>c!=='Tuition & Fees'); // fee income only ever flows through Record Payment, never entered here, to avoid double counting
  function refreshCats(){ catSel.innerHTML = (typeSel.value==='income'?manualIncomeCategories:EXPENSE_CATEGORIES).map(c=>`<option>${c}</option>`).join(''); }
  typeSel.onchange = refreshCats; refreshCats();
  document.getElementById('txClose').onclick = closeModal;
  document.getElementById('txCancel').onclick = closeModal;
  document.getElementById('txSave').onclick = async ()=>{
    const amount = +document.getElementById('txAmount').value;
    if(!amount || amount<=0){ alert('Enter a valid amount.'); return; }
    const type = typeSel.value, category = catSel.value, method = document.getElementById('txMethod').value, date = document.getElementById('txDate').value;
    const key = `financeTransactions:${App.currentTermId}`;
    const list = await DB.get(key, []);
    list.push({ id: uid(), type, category, amount, date, description: document.getElementById('txDesc').value.trim(), method, recordedBy: App.session.name });
    await DB.set(key, list);
    const bankAccounts = await DB.get('bankAccounts', []);
    const accounts = await getChartOfAccounts();
    const assetCode = accountAssetCodeForMethod(method, null, bankAccounts);
    const categoryCode = accountCodeByName(accounts, category);
    if(categoryCode){
      const lines = type==='income'
        ? [{account: assetCode, debit: amount, credit: 0}, {account: categoryCode, debit: 0, credit: amount}]
        : [{account: categoryCode, debit: amount, credit: 0}, {account: assetCode, debit: 0, credit: amount}];
      try{
        await postJournalEntry(App.currentTermId, { date, description: `${category} — ${document.getElementById('txDesc').value.trim() || (type==='income'?'income':'expense')}`, lines, createdBy: App.session.name, source: 'transaction' });
      }catch(err){ console.error('Journal posting failed:', err); }
    }
    await logAction(`Recorded ${type} of K ${amount} (${category})`);
    closeModal(); renderFinance();
  };
}

async function renderFinBudget(body, F, canEdit){
  const budget = await DB.get(`financeBudget:${App.currentTermId}`, {});
  const actualByCat = {}; F.txns.filter(t=>t.type==='expense').forEach(t=> actualByCat[t.category]=(actualByCat[t.category]||0)+(+t.amount||0));
  body.innerHTML = `
    <div class="panel">
      <h2>Budget vs Actual &mdash; ${currentTermName()}</h2>
      <div class="panel-sub">Set a term budget per expense category; actual spend is pulled live from the Income &amp; Expenditure log.</div>
      <div class="table-wrap"><table>
        <thead><tr><th class="left">Category</th><th>Budget (K)</th><th>Actual (K)</th><th>Variance</th><th>Utilization</th>${canEdit?'<th></th>':''}</tr></thead>
        <tbody>${EXPENSE_CATEGORIES.map(cat=>{
          const b = budget[cat] || 0; const a = actualByCat[cat] || 0;
          const variance = Calc.round1(b-a); const util = b>0? Calc.round1(a/b*100) : null;
          return `<tr><td class="left">${cat}</td><td class="num">${canEdit?`<input type="number" class="budgetInput" data-cat="${cat}" value="${b||''}" style="width:100px;padding:5px;border:1px solid var(--line);border-radius:6px;">`:b.toLocaleString()}</td>
          <td class="num">${a.toLocaleString()}</td><td class="num" style="color:${variance<0?'var(--bad)':'var(--good)'};">${variance>=0?'+':''}${variance.toLocaleString()}</td>
          <td class="num">${util!==null?util+'%':'—'}</td>${canEdit?'<td></td>':''}</tr>`;
        }).join('')}</tbody>
      </table></div>
      ${canEdit? `<button class="btn sm" id="saveBudgetBtn" style="margin-top:12px;">Save budget</button>`:''}
    </div>
    <div class="panel"><h2>Utilization by category</h2><div class="chart-box"><canvas id="chBudgetUtil"></canvas></div></div>
  `;
  new Chart(document.getElementById('chBudgetUtil'), {
    type:'bar', data:{labels:EXPENSE_CATEGORIES, datasets:[
      {label:'Budget', data:EXPENSE_CATEGORIES.map(c=>budget[c]||0), backgroundColor:'#C9BBAA', borderRadius:6},
      {label:'Actual', data:EXPENSE_CATEGORIES.map(c=>actualByCat[c]||0), backgroundColor:'#9C3B3B', borderRadius:6}
    ]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{position:'bottom'}}, scales:{y:{beginAtZero:true,grid:{color:'#EEE3D0'}}, x:{grid:{display:false},ticks:{font:{size:9}}}}}
  });
  if(!canEdit) return;
  document.getElementById('saveBudgetBtn').onclick = async ()=>{
    document.querySelectorAll('.budgetInput').forEach(inp=>{ budget[inp.dataset.cat] = +inp.value || 0; });
    await DB.set(`financeBudget:${App.currentTermId}`, budget);
    await logAction('Updated term budget');
    renderFinance();
  };
}

function financeRiskBadge(level){
  const cls = level === 'High' ? 'dash' : level === 'Medium' ? 'Bplus' : 'A';
  return `<span class="badge grade-${cls}">${financeReportSafe(level)}</span>`;
}
function financeStatusBadge(status){
  const cls = status === 'Ready' ? 'A' : status === 'Active' ? 'Bplus' : 'dash';
  return `<span class="badge grade-${cls}">${financeReportSafe(status)}</span>`;
}

function renderFinForecast(body, F){
  const forecast = financeForecastModel(F);
  body.innerHTML = `
    <div class="page-head">
      <div><h2 style="margin:0;">Forecasting &amp; Decision Support</h2><div class="panel-sub">Simple scenario planning for fee collection, enrollment movement, inflation, salary pressure and cash flow.</div></div>
    </div>
    <div class="finance-forecast-grid">
      <div class="panel">
        <h2>What-if scenario</h2>
        <div class="panel-sub">Adjust the assumptions to see the projected next-period position.</div>
        <div class="field-grid">
          <div class="field"><label>Fee collection target (%)</label><input type="number" id="fcCollectionTarget" value="${forecast.state.collectionTarget}"></div>
          <div class="field"><label>Enrollment change (%)</label><input type="number" id="fcEnrollmentChange" value="${forecast.state.enrollmentChange}"></div>
          <div class="field"><label>Expense inflation (%)</label><input type="number" id="fcExpenseInflation" value="${forecast.state.expenseInflation}"></div>
          <div class="field"><label>Salary increase (%)</label><input type="number" id="fcSalaryIncrease" value="${forecast.state.salaryIncrease}"></div>
          <div class="field"><label>Discount / scholarship reserve (%)</label><input type="number" id="fcDiscountReserve" value="${forecast.state.discountReserve}"></div>
        </div>
      </div>
      <div class="panel">
        <h2>Projected position</h2>
        <div class="finance-projection-list">
          <div><span>Projected fee receipts</span><b>${financeCurrency(forecast.fees)}</b></div>
          <div><span>Projected other income</span><b>${financeCurrency(forecast.otherIncome)}</b></div>
          <div><span>Scholarship / discount reserve</span><b>${financeCurrency(forecast.discountReserve)}</b></div>
          <div><span>Projected expenses</span><b>${financeCurrency(forecast.expenses)}</b></div>
          <div><span>Projected surplus / deficit</span><b class="${forecast.surplus < 0 ? 'finance-bad' : 'finance-good'}">${financeCurrency(forecast.surplus)}</b></div>
          <div><span>Projected closing cash</span><b class="${forecast.closingCash < 0 ? 'finance-bad' : 'finance-good'}">${financeCurrency(forecast.closingCash)}</b></div>
        </div>
      </div>
    </div>
    <div class="charts-row">
      <div class="panel"><h2>Current vs forecast</h2><div class="chart-box"><canvas id="chFinanceForecast"></canvas></div></div>
      <div class="panel">
        <h2>Advisor notes</h2>
        ${[
          forecast.surplus < 0 ? {level:'High', text:'The scenario produces a deficit. Review discretionary spend, fee follow-up and salary commitments before approval.'} : {level:'Info', text:'The scenario stays in surplus. Keep monitoring collections and budget utilization.'},
          forecast.closingCash < 0 ? {level:'High', text:'Projected closing cash is negative. Prioritize bank reconciliation, arrears recovery and payment scheduling.'} : {level:'Info', text:'Projected cash remains positive under these assumptions.'},
          F.collectionRate !== null && forecast.state.collectionTarget > F.collectionRate ? {level:'Medium', text:`The model requires collection improvement from ${F.collectionRate}% to ${forecast.state.collectionTarget}%.`} : {level:'Info', text:'Collection target is aligned with current performance.'}
        ].map(note=>`<div class="empty-note finance-note-${note.level.toLowerCase()}">${financeRiskBadge(note.level)} ${financeReportSafe(note.text)}</div>`).join('')}
      </div>
    </div>
    <div class="panel">
      <h2>Forecast basis</h2>
      <div class="table-wrap"><table><thead><tr><th class="left">Driver</th><th>Current</th><th>Scenario</th><th class="left">Use</th></tr></thead><tbody>
        <tr><td class="left">Expected term fees</td><td class="num">${financeCurrency(F.expectedIncome)}</td><td class="num">${financeCurrency(forecast.fees)}</td><td class="left">Fee collection forecast</td></tr>
        <tr><td class="left">Current expenditure</td><td class="num">${financeCurrency(F.expenditure)}</td><td class="num">${financeCurrency(forecast.expenses)}</td><td class="left">Budget and inflation planning</td></tr>
        <tr><td class="left">Payroll cost</td><td class="num">${financeCurrency(F.payrollCost)}</td><td class="num">${financeCurrency(forecast.payroll)}</td><td class="left">Salary forecast</td></tr>
        <tr><td class="left">Cash and bank balance</td><td class="num">${financeCurrency(F.cashBalance)}</td><td class="num">${financeCurrency(forecast.closingCash)}</td><td class="left">Cash flow prediction</td></tr>
      </tbody></table></div>
    </div>
  `;
  ['fcCollectionTarget','fcEnrollmentChange','fcExpenseInflation','fcSalaryIncrease','fcDiscountReserve'].forEach(id=>{
    optionalChangeTarget(id).onchange = ()=>{
      App.finForecastState.collectionTarget = +document.getElementById('fcCollectionTarget').value || 0;
      App.finForecastState.enrollmentChange = +document.getElementById('fcEnrollmentChange').value || 0;
      App.finForecastState.expenseInflation = +document.getElementById('fcExpenseInflation').value || 0;
      App.finForecastState.salaryIncrease = +document.getElementById('fcSalaryIncrease').value || 0;
      App.finForecastState.discountReserve = +document.getElementById('fcDiscountReserve').value || 0;
      renderFinance();
    };
  });
  new Chart(document.getElementById('chFinanceForecast'), {
    type:'bar',
    data:{labels:['Revenue','Expenses','Cash'], datasets:[
      {label:'Current', data:[F.totalRevenue,F.expenditure,F.cashBalance], backgroundColor:'#4A6FA5', borderRadius:6},
      {label:'Forecast', data:[forecast.revenue,forecast.expenses,forecast.closingCash], backgroundColor:'#B9902E', borderRadius:6}
    ]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{position:'bottom'}}, scales:{y:{grid:{color:'#EEE3D0'}}, x:{grid:{display:false}}}}
  });
}

async function renderFinControls(body, F, canEdit){
  const risks = financeRiskFlags(F);
  const coverage = financeRequirementCoverage(F);
  const reviews = await DB.get('financeAuditReviews', []);
  const controls = F.financeControls || financeDefaultControls();
  const accountingRecords = ['Cash Book','General Ledger','Trial Balance','Journal Book','Petty Cash Book','Subsidiary Ledger','Receipts Register','Payments Register','Bank Book','Asset Register','Inventory Register','Debt Register','Creditors Register','Debtors Register','Payroll Register','Fee Register','Student Accounts Ledger','Supplier Ledger','Budget Register','Procurement Register','Donation Register','Grant Register'];
  body.innerHTML = `
    <div class="page-head">
      <div><h2 style="margin:0;">Audit &amp; Controls</h2><div class="panel-sub">Professional control centre for accounting records, security access, audit findings, reporting frequency and questionnaire coverage.</div></div>
    </div>
    <div class="stat-grid">
      ${kpiCard('High Risks', risks.filter(r=>r.level==='High').length)}
      ${kpiCard('Medium Risks', risks.filter(r=>r.level==='Medium').length)}
      ${kpiCard('Coverage Sections', coverage.length)}
      ${kpiCard('Audit Reviews', Array.isArray(reviews) ? reviews.length : 0)}
    </div>
    <div class="finance-control-grid">
      <div class="panel">
        <h2>Finance controls setup</h2>
        <div class="field-grid">
          <div class="field"><label>Accounting system</label><input id="finCtrlSystem" value="${financeReportSafe(controls.accountingSystem)}" ${canEdit?'':'disabled'}></div>
          <div class="field"><label>Reporting frequency</label><select id="finCtrlFrequency" ${canEdit?'':'disabled'}>${['Daily','Weekly','Monthly','Quarterly','Termly','Bi-Annual','Annual','On Demand'].map(option=>`<option ${controls.reportFrequency===option?'selected':''}>${option}</option>`).join('')}</select></div>
          <div class="field"><label>Collection target (%)</label><input type="number" id="finCtrlCollection" value="${controls.collectionTarget}" ${canEdit?'':'disabled'}></div>
          <div class="field"><label>Budget tolerance (%)</label><input type="number" id="finCtrlBudget" value="${controls.budgetTolerance}" ${canEdit?'':'disabled'}></div>
          <div class="field sec-field-wide"><label>Approvers</label><input id="finCtrlApprovers" value="${financeReportSafe(controls.approvers)}" ${canEdit?'':'disabled'}></div>
        </div>
        ${canEdit?`<button class="btn sm" id="finCtrlSave">Save controls</button>`:''}
      </div>
      <div class="panel">
        <h2>Period close checklist</h2>
        <div class="finance-check-list">${(controls.closeChecklist || financeDefaultControls().closeChecklist).map(item=>`<label><input type="checkbox"> <span>${financeReportSafe(item)}</span></label>`).join('')}</div>
      </div>
    </div>
    <div class="panel">
      <h2>Audit risk register</h2>
      <div class="table-wrap"><table><thead><tr><th>Level</th><th class="left">Area</th><th class="left">Finding</th><th class="left">Recommended action</th></tr></thead><tbody>
        ${risks.map(r=>`<tr><td>${financeRiskBadge(r.level)}</td><td class="left">${financeReportSafe(r.area)}</td><td class="left">${financeReportSafe(r.finding)}</td><td class="left">${financeReportSafe(r.action)}</td></tr>`).join('')}
      </tbody></table></div>
    </div>
    <div class="panel">
      <h2>Questionnaire coverage map</h2>
      <div class="table-wrap"><table><thead><tr><th>Section</th><th class="left">Module</th><th>Status</th><th class="left">Evidence in this Finance department</th></tr></thead><tbody>
        ${coverage.map(row=>`<tr><td>${row.section}</td><td class="left">${financeReportSafe(row.module)}</td><td>${financeStatusBadge(row.status)}</td><td class="left">${financeReportSafe(row.evidence)}</td></tr>`).join('')}
      </tbody></table></div>
    </div>
    <div class="finance-control-grid">
      <div class="panel">
        <h2>Accounting records register</h2>
        <div class="finance-record-grid">${accountingRecords.map(record=>`<div class="finance-record-chip"><span>${financeReportSafe(record)}</span><b>Available</b></div>`).join('')}</div>
      </div>
      <div class="panel">
        <h2>Security access matrix</h2>
        <div class="table-wrap"><table><thead><tr><th class="left">Role</th><th class="left">Finance access standard</th></tr></thead><tbody>
          ${financeAccessRows().map(row=>`<tr><td class="left">${financeReportSafe(row[0])}</td><td class="left">${financeReportSafe(row[1])}</td></tr>`).join('')}
        </tbody></table></div>
      </div>
    </div>
    <div class="panel">
      <div class="page-head" style="margin-bottom:10px;"><div><h2 style="margin:0;">Audit review notes</h2><div class="panel-sub">Use this for internal review comments, external auditor observations and management responses.</div></div></div>
      ${canReviewFinance()?`<div class="field"><label>New review note</label><textarea id="finAuditNote" rows="3" placeholder="Record finding, evidence reviewed, recommendation or management response"></textarea></div><button class="btn sm" id="finAuditSave">Save review note</button>`:''}
      <div class="table-wrap" style="margin-top:12px;"><table><thead><tr><th class="left">Date</th><th class="left">Reviewer</th><th class="left">Role</th><th class="left">Note</th></tr></thead><tbody>
        ${(Array.isArray(reviews) ? reviews : []).map(note=>`<tr><td class="left">${financeReportSafe(fmtDateTime(note.ts))}</td><td class="left">${financeReportSafe(note.user)}</td><td class="left">${financeReportSafe(note.role)}</td><td class="left">${financeReportSafe(note.text)}</td></tr>`).join('') || `<tr><td colspan="4" style="text-align:center;padding:16px;color:var(--ink-soft);">No audit review notes yet.</td></tr>`}
      </tbody></table></div>
    </div>
  `;
  if(canEdit){
    document.getElementById('finCtrlSave').onclick = async ()=>{
      const next = Object.assign(financeDefaultControls(), {
        accountingSystem:document.getElementById('finCtrlSystem').value.trim() || 'Integrated School ERP',
        reportFrequency:document.getElementById('finCtrlFrequency').value,
        collectionTarget:+document.getElementById('finCtrlCollection').value || 90,
        budgetTolerance:+document.getElementById('finCtrlBudget').value || 10,
        approvers:document.getElementById('finCtrlApprovers').value.trim()
      });
      await DB.set('financeControls', next);
      await logAction('Updated finance control settings');
      renderFinance();
    };
  }
  const saveAudit = document.getElementById('finAuditSave');
  if(saveAudit) saveAudit.onclick = async ()=>{
    const text = document.getElementById('finAuditNote').value.trim();
    if(!text){ alert('Write a review note first.'); return; }
    const list = await DB.get('financeAuditReviews', []);
    list.unshift({id:financeId('audit'), text, ts:Date.now(), user:(App.session && App.session.name) || 'Finance', role:(App.session && App.session.role) || ''});
    await DB.set('financeAuditReviews', list.slice(0,200));
    await logAction('Recorded a finance audit review note');
    renderFinance();
  };
}

async function financeCreateSecretarialTask(item){
  const tasks = await DB.get('secretarial:tasks', []);
  tasks.unshift({
    id:financeId('sec_task'),
    task:`Finance follow-up: ${item.title}`,
    description:item.detail || `${item.source} requires finance review.`,
    source:item.source,
    sourceId:item.id,
    assignedTo:'Finance Office',
    dueDate:item.dueDate || financeToday(),
    priority:item.priority || 'Medium',
    status:'Pending',
    comments:'',
    createdAt:Date.now(),
    createdBy:(App.session && App.session.name) || 'Finance'
  });
  await DB.set('secretarial:tasks', tasks);
  await logAction(`Created Secretarial finance follow-up for ${item.title}`);
  alert('Finance follow-up task created in Secretarial Office.');
  renderFinance();
}

async function financeMarkSecretarialReviewed(item){
  const records = await DB.get(item.storageKey, []);
  const record = Array.isArray(records) ? records.find(r=>r.id===item.id) : null;
  if(!record){ alert('The source record could not be found.'); return; }
  record.financeReviewedAt = new Date().toISOString();
  record.financeReviewedBy = (App.session && App.session.name) || 'Finance';
  await DB.set(item.storageKey, records);
  await logAction(`Marked Secretarial finance item reviewed: ${item.title}`);
  renderFinance();
}

function renderFinSecretarialIntake(body, F, canEdit){
  const items = F.secretarialItems || [];
  App.finIntakeStatus = App.finIntakeStatus || 'open';
  const visible = items.filter(item=> App.finIntakeStatus === 'all' || item.open);
  const bySource = {};
  items.forEach(item=> bySource[item.source] = (bySource[item.source] || 0) + 1);
  body.innerHTML = `
    <div class="page-head">
      <div><h2 style="margin:0;">Secretarial Intake for Finance</h2><div class="panel-sub">Uses office requests, correspondence, meetings, documents and compliance records to route finance work to the right team.</div></div>
      <div class="head-actions"><button class="btn line sm" id="finOpenSecretarial">Open Secretarial Office</button></div>
    </div>
    <div class="stat-grid">
      ${kpiCard('Open Finance Items', items.filter(item=>item.open).length)}
      ${kpiCard('High Priority', items.filter(item=>item.open && ['High','Critical'].includes(item.priority)).length)}
      ${kpiCard('Supplier / Procurement', items.filter(item=>/supplier|procurement|invoice|quotation/i.test(item.detail)).length)}
      ${kpiCard('Documents / Compliance', items.filter(item=>['Document','Compliance'].includes(item.source)).length)}
    </div>
    <div class="finance-intake-source-grid">
      ${Object.entries(bySource).map(([source,count])=>`<div class="finance-link-card"><span>${financeReportSafe(source)}</span><b>${count}</b></div>`).join('') || `<div class="empty-note">No finance-related Secretarial items found.</div>`}
    </div>
    <div class="panel">
      <div class="page-head" style="margin-bottom:10px;">
        <div><h2 style="margin:0;">Finance office queue</h2><div class="panel-sub">Review, create a follow-up task, or mark the source record as finance-reviewed.</div></div>
        <select id="finIntakeStatus" style="padding:7px 10px;border:1px solid var(--line);border-radius:8px;">
          <option value="open" ${App.finIntakeStatus==='open'?'selected':''}>Open items</option>
          <option value="all" ${App.finIntakeStatus==='all'?'selected':''}>All matched items</option>
        </select>
      </div>
      <div class="table-wrap"><table><thead><tr><th class="left">Source</th><th class="left">Title</th><th>Status</th><th>Priority</th><th>Due date</th><th class="left">Owner</th><th class="left">Detail</th><th>Actions</th></tr></thead><tbody>
        ${visible.map((item,index)=>`<tr>
          <td class="left">${financeReportSafe(item.source)}</td>
          <td class="left">${financeReportSafe(item.title)}</td>
          <td>${financeReportSafe(item.status || '-')}</td>
          <td>${financeRiskBadge(item.priority === 'Critical' || item.priority === 'High' ? 'High' : item.priority === 'Medium' ? 'Medium' : 'Info')}</td>
          <td class="num">${financeReportSafe(item.dueDate || '-')}</td>
          <td class="left">${financeReportSafe(item.owner || '-')}</td>
          <td class="left">${financeReportSafe(item.detail || '-')}</td>
          <td><button class="edit-col-btn" data-finintake-open="${index}">Open</button>${canEdit?` <button class="edit-col-btn" data-finintake-task="${index}">Task</button> <button class="del-col-btn" data-finintake-review="${index}">Reviewed</button>`:''}</td>
        </tr>`).join('') || `<tr><td colspan="8" style="text-align:center;padding:16px;color:var(--ink-soft);">No matching office items for this filter.</td></tr>`}
      </tbody></table></div>
    </div>
  `;
  document.getElementById('finOpenSecretarial').onclick = ()=>{ App.secretarialSection = 'dashboard'; goPage('secretarial'); };
  optionalChangeTarget('finIntakeStatus').onchange = e=>{ App.finIntakeStatus = e.target.value; renderFinance(); };
  document.querySelectorAll('[data-finintake-open]').forEach(btn=> btn.onclick = ()=>{
    const item = visible[+btn.dataset.finintakeOpen];
    App.secretarialSection = item.sourceKey || 'dashboard';
    goPage('secretarial');
  });
  document.querySelectorAll('[data-finintake-task]').forEach(btn=> btn.onclick = ()=> financeCreateSecretarialTask(visible[+btn.dataset.finintakeTask]));
  document.querySelectorAll('[data-finintake-review]').forEach(btn=> btn.onclick = ()=> financeMarkSecretarialReviewed(visible[+btn.dataset.finintakeReview]));
}

function financeReportData(kind, F){
  if(kind === 'outstanding'){
    return {
      title:'Outstanding Fees by Class',
      headers:['Class','Pupils','Collected (K)','Outstanding (K)'],
      rows:F.byClassOutstanding.map(r=>({
        cells:[CLASS_LABEL[r.ck].replace(/&mdash;/g,'-'), r.pupils, r.collected, r.outstanding],
        className:CLASS_LABEL[r.ck].replace(/&mdash;/g,'-')
      }))
    };
  }
  if(kind === 'payments'){
    return {
      title:'Payment Transactions',
      headers:['Receipt No','Student','Admission No','Class','Amount','Method','Gateway','Reference','Status','Date'],
      filters:[{key:'status', label:'All statuses', options:['Successful','Pending','Failed']}, {key:'method', label:'All methods', options:PAYMENT_METHODS}],
      rows:F.paymentRows.map(p=>({
        cells:[p.receiptNo, p.studentName, p.admNo, p.className, p.amount, p.method, p.gateway, p.reference, p.status, p.date],
        status:p.status,
        method:p.method,
        className:p.className
      }))
    };
  }
  if(kind === 'income'){
    return {
      title:'Income and Expenditure Statement',
      headers:['Line Item','Amount (K)'],
      rows:[
        {cells:['Fee Collection', F.totalCollectedThisTerm]},
        {cells:['Other Income', F.otherIncome]},
        {cells:['Total Revenue', F.totalRevenue]},
        {cells:['Total Expenditure', F.expenditure]},
        {cells:[F.netPosition>=0?'Surplus':'Deficit', Math.abs(F.netPosition)]}
      ]
    };
  }
  if(kind === 'balance'){
    const statement = typeof incomeStatement === 'function' ? incomeStatement(F.glEntries || [], F.glAccounts || []) : {netSurplus:F.netPosition};
    const bs = typeof balanceSheet === 'function' ? balanceSheet(F.glEntries || [], F.glAccounts || [], statement.netSurplus) : null;
    return {
      title:'Statement of Financial Position',
      headers:['Section','Line Item','Amount (K)'],
      rows:bs ? [
        ...bs.assets.map(r=>({cells:['Assets', r.name, r.amount]})),
        {cells:['Assets','Total Assets',bs.totalAssets]},
        ...bs.liabilities.map(r=>({cells:['Liabilities', r.name, r.amount]})),
        {cells:['Liabilities','Total Liabilities',bs.totalLiabilities]},
        ...bs.equity.map(r=>({cells:['Equity', r.name, r.amount]})),
        {cells:['Equity','Current Surplus / Deficit',bs.netSurplus]},
        {cells:['Equity','Total Equity',bs.totalEquity]},
        {cells:['Check',bs.balances ? 'Balanced' : 'Out of balance', Math.abs(bs.totalAssets - (bs.totalLiabilities + bs.totalEquity))]}
      ] : []
    };
  }
  if(kind === 'cashflow'){
    const cf = typeof cashFlowStatement === 'function' ? cashFlowStatement(F.glEntries || [], F.glAccounts || []) : {inflow:F.totalRevenue,outflow:F.expenditure,net:F.netPosition};
    return {
      title:'Statement of Cash Flows',
      headers:['Line Item','Amount (K)'],
      rows:[
        {cells:['Cash inflows', cf.inflow]},
        {cells:['Cash outflows', cf.outflow]},
        {cells:['Net cash movement', cf.net]},
        {cells:['Cash in hand', F.cashInHand]},
        {cells:['Bank and wallet balance', F.bankBalance]},
        {cells:['Total cash and bank balance', F.cashBalance]}
      ]
    };
  }
  if(kind === 'budget'){
    return {
      title:'Budget Variance Report',
      headers:['Category','Budget (K)','Actual (K)','Variance (K)','Utilization'],
      rows:financeBudgetRows(F).map(r=>({cells:[r.category, r.budget, r.actual, r.variance, r.utilization===null ? '-' : r.utilization+'%']}))
    };
  }
  if(kind === 'revenue'){
    const byCat = {'Fee Collection':F.totalCollectedThisTerm};
    F.txns.filter(t=>t.type==='income').forEach(t=> byCat[t.category]=(byCat[t.category]||0)+(+t.amount||0));
    return {
      title:'Revenue Report',
      headers:['Income Source','Amount (K)'],
      rows:Object.entries(byCat).map(([category, amount])=>({cells:[category, Calc.round1(amount)]}))
    };
  }
  if(kind === 'expense'){
    const byCat = {};
    F.txns.filter(t=>t.type==='expense').forEach(t=> byCat[t.category]=(byCat[t.category]||0)+(+t.amount||0));
    return {
      title:'Expense Report',
      headers:['Expense Category','Amount (K)'],
      rows:Object.entries(byCat).map(([category, amount])=>({cells:[category, Calc.round1(amount)]}))
    };
  }
  if(kind === 'receivables'){
    return {
      title:'Accounts Receivable - Outstanding Fees',
      headers:['Pupil','Admission No','Class','Net Charges','Paid','Balance','Status'],
      filters:[{key:'status', label:'All statuses', options:['Partial','Owing']}],
      rows:F.rows.filter(r=>r.balance>0).map(r=>({
        cells:[r.s.name, r.s.admNo || '', CLASS_LABEL[r.ck].replace(/&mdash;/g,'-'), r.netCharges, r.paid, r.balance, r.paid>0 ? 'Partial' : 'Owing'],
        status:r.paid>0 ? 'Partial' : 'Owing',
        className:CLASS_LABEL[r.ck].replace(/&mdash;/g,'-')
      }))
    };
  }
  if(kind === 'payables'){
    return {
      title:'Accounts Payable - Supplier Invoices',
      headers:['Supplier','Description','Category','Amount (K)','Due Date','Status'],
      filters:[{key:'status', label:'All statuses', options:['Unpaid','Paid']}],
      rows:(F.supplierInvoices || []).map(inv=>({
        cells:[inv.supplierName, inv.description, inv.category || '', +inv.amount || 0, inv.dueDate || '', inv.status || 'Unpaid'],
        status:inv.status || 'Unpaid'
      }))
    };
  }
  if(kind === 'payroll'){
    return {
      title:'Payroll Summary',
      headers:['Pay Run','Date','Staff Count','Gross Pay (K)','Net Pay (K)','Status'],
      rows:(F.payrollHistory || []).map((run,i)=>({cells:[run.ref || `Run ${i+1}`, run.date || '', run.staffCount || '', run.totalGross || 0, run.totalNet || run.totalGross || 0, run.status || 'Posted']}))
    };
  }
  if(kind === 'assets'){
    return {
      title:'Fixed Asset Report',
      headers:['Asset','Category','Cost (K)','Accumulated Depreciation (K)','Net Book Value (K)','Assigned To','Status'],
      rows:(F.fixedAssets || []).map(a=>({cells:[a.name, a.category, +a.cost || 0, +a.accumulatedDepreciationPosted || 0, Calc.round1((+a.cost || 0) - (+a.accumulatedDepreciationPosted || 0)), a.assignedTo || '', a.status || 'Active']}))
    };
  }
  if(kind === 'inventory'){
    return {
      title:'Inventory Report',
      headers:['Item','SKU / Barcode','Category','Quantity','Unit Cost (K)','Value (K)','Minimum Level','Status'],
      rows:(F.inventoryStock || []).map(item=>({cells:[item.name, item.sku || '', item.category || '', item.qty || 0, item.unitCost || 0, Calc.round1((+item.qty || 0)*(+item.unitCost || 0)), item.minLevel || 0, (+item.qty || 0) <= (+item.minLevel || 0) ? 'Reorder' : 'OK']}))
    };
  }
  if(kind === 'ratios'){
    return {
      title:'Financial Ratios Report',
      headers:['Ratio','Value','Interpretation'],
      rows:financeRatioRows(F).map(r=>({cells:[r.name, r.value, r.note]}))
    };
  }
  if(kind === 'audit'){
    return {
      title:'Audit Report',
      headers:['Level','Area','Finding','Recommended Action'],
      rows:financeRiskFlags(F).map(r=>({cells:[r.level, r.area, r.finding, r.action], level:r.level}))
    };
  }
  if(kind === 'summary'){
    return {
      title:'Management Financial Summary',
      headers:['Period','Revenue (K)','Expenditure (K)','Surplus / Deficit (K)','Fees Collected (K)','Expected Fees (K)'],
      rows:F.termSeries.map(t=>({cells:[t.term, t.revenue, t.expense, Calc.round1(t.revenue - t.expense), t.collected, t.charges]}))
    };
  }
  return {
    title:'Fee Collection Report',
    headers:['Pupil','Admission No','Class','Charges','Paid','Balance','Status'],
    filters:[{key:'status', label:'All statuses', options:['Paid','Partial','Owing']}],
    rows:F.rows.map(r=>{
      const status = r.balance<=0 ? 'Paid' : r.paid>0 ? 'Partial' : 'Owing';
      return {
        cells:[r.s.name, r.s.admNo || '', CLASS_LABEL[r.ck].replace(/&mdash;/g,'-'), r.netCharges, r.paid, r.balance, status],
        status,
        className:CLASS_LABEL[r.ck].replace(/&mdash;/g,'-')
      };
    })
  };
}

function financeReportTableHtml(report, rows){
  return `<h1>${financeReportSafe(report.title)}</h1><div class="meta">${financeReportSafe(SETTINGS.schoolName)} - ${financeReportSafe(currentTermName())}</div>
    <table><thead><tr>${report.headers.map(h=>`<th>${financeReportSafe(h)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r=>`<tr>${r.cells.map(c=>`<td>${financeReportSafe(c === '' ? '-' : c)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${report.headers.length}">No records found.</td></tr>`}</tbody></table>`;
}

function renderFinReports(body, F){
  const reportOptions = [
    {k:'fee', l:'Fee Collection'},
    {k:'outstanding', l:'Outstanding Fees'},
    {k:'payments', l:'Payment Transactions'},
    {k:'income', l:'Income and Expenditure'},
    {k:'balance', l:'Balance Sheet'},
    {k:'cashflow', l:'Cash Flow'},
    {k:'budget', l:'Budget Variance'},
    {k:'revenue', l:'Revenue'},
    {k:'expense', l:'Expense'},
    {k:'receivables', l:'Accounts Receivable'},
    {k:'payables', l:'Accounts Payable'},
    {k:'payroll', l:'Payroll Summary'},
    {k:'assets', l:'Fixed Assets'},
    {k:'inventory', l:'Inventory'},
    {k:'ratios', l:'Financial Ratios'},
    {k:'audit', l:'Audit Report'},
    {k:'summary', l:'Monthly / Quarterly / Annual Summary'}
  ];
  App.finReportKind = App.finReportKind || 'fee';
  const report = financeReportData(App.finReportKind, F);
  const tid = 'finCentralReports';
  const st = TableUI.state(tid, {pageSize:20});
  const filtered = TableUI.filterSort(report.rows, st, {searchFields:[r=>r.cells.join(' ')]});
  const pg = TableUI.paginate(filtered, st);
  body.innerHTML = `
    <div class="panel">
      <div class="page-head" style="margin-bottom:10px;">
        <div><h2 style="margin:0;">Financial Reports</h2><div class="panel-sub">Centralized reports with filtering, sorting, previews, print and export.</div></div>
        <div class="head-actions">
          <select id="finReportKind" style="padding:7px 10px;border:1px solid var(--line);border-radius:8px;">
            ${reportOptions.map(o=>`<option value="${o.k}" ${App.finReportKind===o.k?'selected':''}>${o.l}</option>`).join('')}
          </select>
          <button class="btn line sm" id="finReportPreview">Preview</button>
          <button class="btn line sm" id="finReportPrint">Print</button>
          <button class="btn line sm" id="finReportExcel">Export Excel</button>
          <button class="btn line sm" id="finReportPdf">Export PDF</button>
        </div>
      </div>
      ${TableUI.toolbarHtml(tid, {placeholder:'Search this report...', filterOptions:report.filters || []})}
      <div class="table-wrap"><table>
        <thead><tr>${report.headers.map((h,i)=>TableUI.sortTh(tid, r=>r.cells[i], h, {cls:i===0?'left':''})).join('')}</tr></thead>
        <tbody>${pg.pageRows.map(r=>`<tr>${r.cells.map((c,i)=>`<td class="${i===0?'left':'num'}">${financeReportSafe(c === '' ? '-' : c)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${report.headers.length}" style="text-align:center;padding:16px;color:var(--ink-soft);">No records found.</td></tr>`}</tbody>
      </table></div>
      ${TableUI.paginationHtml(tid, pg)}
    </div>
  `;
  optionalChangeTarget('finReportKind').onchange = e=>{ App.finReportKind = e.target.value; TableUI.resetState(tid); renderFinance(); };
  document.getElementById('finReportPreview').onclick = ()=> financePreviewSection(financeReportTableHtml(report, filtered), `${report.title} - ${currentTermName()}`, report.headers.length > 6 ? 'landscape' : 'portrait');
  document.getElementById('finReportPrint').onclick = ()=> Export.printSection(financeReportTableHtml(report, filtered), `${report.title} - ${currentTermName()}`, report.headers.length > 6 ? 'landscape' : 'portrait');
  document.getElementById('finReportExcel').onclick = ()=> Export.toExcel(report.headers, filtered.map(r=>r.cells), `${report.title.replace(/\s+/g,'_')}_${currentTermName().replace(/\s+/g,'_')}`, report.title.slice(0,31));
  document.getElementById('finReportPdf').onclick = ()=> Export.toPDF(`${report.title} - ${currentTermName()}`, report.headers, filtered.map(r=>r.cells), `${report.title.replace(/\s+/g,'_')}_${currentTermName().replace(/\s+/g,'_')}`);
  TableUI.wire(tid, renderFinance);
}

async function renderFinanceDepartmentTab(tab, opts){
  opts = opts || {};
  App.finTab = tab;
  if(opts.cashTab) App.finCashTab = opts.cashTab;
  if(opts.procTab) App.finProcTab = opts.procTab;
  if(opts.invTab) App.finInvTab = opts.invTab;
  if(opts.payTab) App.finPayTab = opts.payTab;
  return renderFinance();
}

async function renderFinanceMainDepartment(){ App.finTab = 'dashboard'; return renderFinance(); }

async function renderFinanceReportsDepartment(){ return renderFinanceDepartmentTab('reports'); }
async function renderFinanceGLDepartment(){ return renderFinanceDepartmentTab('gl'); }
async function renderFinanceCashDepartment(){ return renderFinanceDepartmentTab('cash'); }
async function renderFinanceProcurementDepartment(){ return renderFinanceDepartmentTab('procurement'); }
async function renderFinanceInventoryDepartment(){ return renderFinanceDepartmentTab('inventory', { invTab:'stock' }); }
async function renderFinanceAssetsDepartment(){ return renderFinanceDepartmentTab('inventory', { invTab:'assets' }); }
async function renderFinancePayrollDepartment(){ return renderFinanceDepartmentTab('payroll'); }

function financeId(prefix){
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,7)}`;
}

function financeLegacyCode(accountId, accounts){
  const byCode = accounts.find(a=>a.code === accountId);
  if(byCode) return byCode.code;
  const byName = (name)=> accountCodeByName(accounts, name);
  const map = {
    acc_cash:'1000',
    acc_bank:'1010',
    acc_ar_students:byName('Tuition & Fees') || '4000',
    acc_assets_fixed:'1300',
    acc_ap_suppliers:'2000',
    acc_loans:'2000',
    acc_equity:'3000',
    acc_fee_income:byName('Tuition & Fees') || '4000',
    acc_transport_income:byName('Tuition & Fees') || '4000',
    acc_grants:byName('Grants') || '4003',
    acc_salary_expense:byName('Salaries') || '5005',
    acc_teaching_expense:byName('Teaching Materials') || '5004',
    acc_utilities:byName('Utilities') || '5000',
    acc_maintenance:byName('Maintenance') || '5002',
    acc_fee_discounts:byName('Fee Discounts & Waivers') || '5011',
    acc_depreciation_expense:byName('Depreciation') || '5010'
  };
  return map[accountId] || accountId;
}

async function financeEnsureData(){
  const accounts = await getChartOfAccounts();
  const journals = await getPostedEntries(App.currentTermId);
  const mappedAccounts = accounts.map(a=>({
    id:a.code,
    code:a.code,
    name:a.name,
    type:a.type === 'Asset' ? 'Assets' : a.type === 'Liability' ? 'Liabilities' : a.type === 'Expense' ? 'Expenses' : a.type,
    active:true
  }));
  return {
    accounts:mappedAccounts,
    journals,
    invoices:await DB.get(`feeLedger:${App.currentTermId}:${App.currentClass || CLASS_ORDER[0]}`, {}),
    bills:await DB.get(`supplierInvoices:${App.currentTermId}`, []),
    suppliers:await DB.get('suppliers', []),
    budgets:await DB.get(`financeBudget:${App.currentTermId}`, {}),
    settings:{
      cashAccountId:'1000',
      bankAccountId:'1010',
      receivableAccountId:accountCodeByName(accounts, 'Tuition & Fees') || '4000',
      payableAccountId:'2000',
      feeIncomeAccountId:accountCodeByName(accounts, 'Tuition & Fees') || '4000',
      transportIncomeAccountId:accountCodeByName(accounts, 'Tuition & Fees') || '4000',
      discountAccountId:accountCodeByName(accounts, 'Fee Discounts & Waivers') || '5011'
    }
  };
}

async function financeSaveJournal(journal){
  try{
    const accounts = await getChartOfAccounts();
    const lines = (journal.lines || []).map(line=>({
      account:financeLegacyCode(line.accountId, accounts),
      debit:+line.debit || 0,
      credit:+line.credit || 0,
      entity:line.desc || ''
    }));
    const entry = await postJournalEntry(App.currentTermId, {
      date:journal.date,
      description:journal.memo || journal.ref || 'Finance journal',
      lines,
      createdBy:(App.session && App.session.name) || 'Finance',
      source:journal.source || 'legacy-finance'
    });
    await logAction(`Posted finance journal ${journal.ref || entry.ref}: ${journal.memo || entry.description}`);
    return { ok:true, entry };
  }catch(err){
    return { ok:false, error:err.message || String(err) };
  }
}
