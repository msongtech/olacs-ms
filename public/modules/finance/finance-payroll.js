function defaultPayrollSettings(){
  return {
    napsaRate: 0.05, napsaCeiling: 999999999, // 5% of gross, no realistic ceiling set by default — configure your current NAPSA ceiling
    nhimaRate: 0.01,
    payeBands: [ // verify against current ZRA PAYE bands before relying on this for filing
      {upTo: 5100, rate: 0},
      {upTo: 7100, rate: 0.20},
      {upTo: 9200, rate: 0.30},
      {upTo: Infinity, rate: 0.37}
    ]
  };
}
function computePAYE(gross, bands){
  let tax = 0, lower = 0;
  for(const band of bands){
    const upper = band.upTo;
    if(gross > lower){
      const taxableInBand = Math.min(gross, upper) - lower;
      tax += taxableInBand * band.rate;
    }
    lower = band.upTo;
    if(gross <= band.upTo) break;
  }
  return Calc.round1(Math.max(0, tax));
}
function computePayslip(employee, payrollSettings){
  const basic = +employee.basicSalary || 0;
  const allowances = (employee.allowances||[]).reduce((a,x)=>a+(+x.amount||0), 0);
  const gross = Calc.round1(basic + allowances);
  const napsa = Calc.round1(Math.min(gross, payrollSettings.napsaCeiling) * payrollSettings.napsaRate);
  const nhima = Calc.round1(gross * payrollSettings.nhimaRate);
  const paye = computePAYE(gross, payrollSettings.payeBands);
  const advances = (employee.pendingAdvanceDeduction||0);
  const totalDeductions = Calc.round1(napsa+nhima+paye+advances);
  const netPay = Calc.round1(gross - totalDeductions);
  return { gross, napsa, nhima, paye, advances, totalDeductions, netPay, allowances };
}

async function renderFinPayroll(body, F, canEdit){
  App.finPayTab = App.finPayTab || 'employees';
  const employees = await DB.get('payrollEmployees', []);
  const payrollSettings = await DB.get('payrollSettings', defaultPayrollSettings());
  const SUB_TABS = [{k:'employees', l:'Employees'}, {k:'run', l:'Run Payroll'}, {k:'settings', l:'Statutory Settings'}, {k:'history', l:'Payroll History'}];
  body.innerHTML = `
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">${SUB_TABS.map(t=>`<button class="btn ${App.finPayTab===t.k?'gold':'line'} sm" data-finpaysub="${t.k}">${t.l}</button>`).join('')}</div>
    <div id="finPaySubBody"></div>
  `;
  document.querySelectorAll('[data-finpaysub]').forEach(btn=> btn.onclick = ()=>{ App.finPayTab = btn.dataset.finpaysub; renderFinPayroll(body, F, canEdit); });
  const sub = document.getElementById('finPaySubBody');
  if(App.finPayTab==='employees') renderPayrollEmployeesTab(sub, employees, canEdit);
  else if(App.finPayTab==='run') await renderPayrollRunTab(sub, employees, payrollSettings, canEdit);
  else if(App.finPayTab==='settings') renderPayrollSettingsTab(sub, payrollSettings, canEdit);
  else if(App.finPayTab==='history') await renderPayrollHistoryTab(sub);
}

function renderPayrollEmployeesTab(body, employees, canEdit){
  const tid = 'finPayrollEmployees';
  const st = TableUI.state(tid, {pageSize:20});
  const indexed = employees.map((e,idx)=>({e,idx}));
  const filtered = TableUI.filterSort(indexed, st, {searchFields:[x=>x.e.name,x=>x.e.position]});
  const pg = TableUI.paginate(filtered, st);
  body.innerHTML = `
    <div class="page-head"><div><h2 style="margin:0;">Employees</h2></div>
      ${canEdit?`<div class="head-actions"><button class="btn line sm" id="importTeachersBtn">Import from Teachers</button><button class="btn sm" id="empAddBtn">+ Add employee</button></div>`:''}</div>
    <div class="panel">${TableUI.toolbarHtml(tid,{placeholder:'Search employee name or position...'})}<div class="table-wrap"><table><thead><tr><th class="sn-th">SN</th>${TableUI.sortTh(tid,x=>x.e.name,'Name',{cls:'left'})}${TableUI.sortTh(tid,x=>x.e.position||'','Position',{cls:'left'})}<th>Basic Salary (K)</th><th>Allowances (K)</th><th></th></tr></thead>
      <tbody>${pg.pageRows.map(({e,idx},i)=>`<tr><td class="sn-cell">${TableUI.serial(pg,i)}</td><td class="left">${e.name}</td><td class="left">${e.position||'—'}</td><td class="num">${(+e.basicSalary).toLocaleString()}</td>
        <td class="num">${(e.allowances||[]).reduce((a,x)=>a+(+x.amount||0),0).toLocaleString()}</td>
        <td>${canEdit? `<button class="del-col-btn" data-delemp="${idx}">Remove</button>`:''}</td></tr>`).join('') || `<tr><td colspan="6" style="text-align:center;padding:16px;color:var(--ink-soft);">No employees added yet.</td></tr>`}</tbody>
    </table></div>${TableUI.paginationHtml(tid,pg)}</div>`;
  TableUI.wire(tid, ()=>renderPayrollEmployeesTab(body,employees,canEdit));
  if(!canEdit) return;
  document.getElementById('empAddBtn').onclick = ()=> openEmployeeModal(employees);
  document.getElementById('importTeachersBtn').onclick = async ()=>{
    const teachers = await DB.get('teachers', []);
    let added=0;
    teachers.forEach(t=>{ if(!employees.some(e=>e.name===t.name)){ employees.push({ id: uid(), name:t.name, position:'Teacher', basicSalary:0, allowances:[] }); added++; } });
    await DB.set('payrollEmployees', employees);
    alert(`Imported ${added} teacher(s). Set their basic salary before running payroll.`);
    renderFinance();
  };
  document.querySelectorAll('[data-delemp]').forEach(btn=> btn.addEventListener('click', async ()=>{ employees.splice(+btn.dataset.delemp,1); await DB.set('payrollEmployees', employees); renderFinance(); }));
}
function openEmployeeModal(employees){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Add employee</h3></div><button class="modal-close" id="empClose">&times;</button></div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Name</label><input type="text" id="empName"></div>
        <div class="field"><label>Position</label><input type="text" id="empPosition"></div>
        <div class="field"><label>Basic salary (K)</label><input type="number" id="empSalary"></div>
        <div class="field"><label>Allowances total (K)</label><input type="number" id="empAllowance" value="0"></div>
      </div>
      <div class="modal-actions"><button class="btn line sm" id="empCancel">Cancel</button><button class="btn sm" id="empSave">Save</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('empClose').onclick = closeModal; document.getElementById('empCancel').onclick = closeModal;
  document.getElementById('empSave').onclick = async ()=>{
    const name = document.getElementById('empName').value.trim(); if(!name) return;
    const allowanceAmt = +document.getElementById('empAllowance').value || 0;
    employees.push({ id: uid(), name, position: document.getElementById('empPosition').value.trim(), basicSalary: +document.getElementById('empSalary').value||0, allowances: allowanceAmt? [{label:'Allowance', amount:allowanceAmt}]:[] });
    await DB.set('payrollEmployees', employees);
    closeModal(); renderFinance();
  };
}

async function renderPayrollRunTab(body, employees, payrollSettings, canEdit){
  if(!employees.length){ body.innerHTML = `<div class="empty-note">Add employees first, under the Employees tab.</div>`; return; }
  const payslips = employees.map(e=>({e, slip: computePayslip(e, payrollSettings)}));
  const totalGross = Calc.round1(payslips.reduce((a,p)=>a+p.slip.gross,0));
  const totalNet = Calc.round1(payslips.reduce((a,p)=>a+p.slip.netPay,0));
  const totalPaye = Calc.round1(payslips.reduce((a,p)=>a+p.slip.paye,0));
  const totalNapsa = Calc.round1(payslips.reduce((a,p)=>a+p.slip.napsa,0));
  const totalNhima = Calc.round1(payslips.reduce((a,p)=>a+p.slip.nhima,0));
  body.innerHTML = `
    <div class="empty-note">&#8505;&nbsp; Verify PAYE/NAPSA/NHIMA rates under Statutory Settings against current official rates before relying on this for actual filing.</div>
    <div class="panel">
      <h2>Run Payroll &mdash; ${currentTermName()}</h2>
      <div class="table-wrap"><table><thead><tr><th class="sn-th">SN</th><th class="left">Employee</th><th>Gross (K)</th><th>PAYE</th><th>NAPSA</th><th>NHIMA</th><th>Net Pay (K)</th></tr></thead>
        <tbody>${payslips.map((p,i)=>`<tr><td class="sn-cell">${i+1}</td><td class="left">${p.e.name}</td><td class="num">${p.slip.gross.toLocaleString()}</td><td class="num">${p.slip.paye.toLocaleString()}</td><td class="num">${p.slip.napsa.toLocaleString()}</td><td class="num">${p.slip.nhima.toLocaleString()}</td><td class="num" style="font-weight:700;">${p.slip.netPay.toLocaleString()}</td></tr>`).join('')}</tbody>
        <tfoot><tr style="font-weight:700;background:#F3E9D3;"><td></td><td class="left">Total</td><td class="num">${totalGross.toLocaleString()}</td><td class="num">${totalPaye.toLocaleString()}</td><td class="num">${totalNapsa.toLocaleString()}</td><td class="num">${totalNhima.toLocaleString()}</td><td class="num">${totalNet.toLocaleString()}</td></tr></tfoot>
      </table></div>
      ${canEdit? `<div style="display:flex;gap:8px;margin-top:12px;align-items:center;">
        <label style="font-size:12px;">Pay net salaries via <select id="payrollMethod">${PAYMENT_METHODS.map(m=>`<option>${m}</option>`).join('')}</select></label>
        <button class="btn sm" id="postPayrollBtn">Post payroll to General Ledger</button>
      </div>` : ''}
    </div>`;
  if(!canEdit) return;
  document.getElementById('postPayrollBtn').onclick = async ()=>{
    if(!confirm(`Post this payroll run? Total net pay: K ${totalNet.toLocaleString()}, plus K ${(totalPaye+totalNapsa+totalNhima).toLocaleString()} in statutory deductions payable.`)) return;
    const method = document.getElementById('payrollMethod').value;
    const bankAccounts = await DB.get('bankAccounts', []);
    const assetCode = accountAssetCodeForMethod(method, null, bankAccounts);
    const accounts = await getChartOfAccounts();
    const salariesCode = accountCodeByName(accounts, 'Salaries');
    const date = new Date().toISOString().slice(0,10);
    const lines = [
      {account: salariesCode, debit: totalGross, credit: 0},
      {account: assetCode, debit: 0, credit: totalNet},
    ];
    if(totalPaye>0) lines.push({account:'2100', debit:0, credit: totalPaye});
    if(totalNapsa>0) lines.push({account:'2110', debit:0, credit: totalNapsa});
    if(totalNhima>0) lines.push({account:'2120', debit:0, credit: totalNhima});
    try{
      await postJournalEntry(App.currentTermId, { date, description: `Payroll run — ${employees.length} employee(s)`, lines, createdBy: App.session.name, source:'payroll' });
    }catch(err){ alert(err.message); return; }
    const history = await DB.get(`payrollHistory:${App.currentTermId}`, []);
    history.push({ id: uid(), date, employeeCount: employees.length, totalGross, totalNet, totalPaye, totalNapsa, totalNhima, method, postedBy: App.session.name });
    await DB.set(`payrollHistory:${App.currentTermId}`, history);
    await logAction(`Posted payroll run for ${employees.length} employee(s) — net K ${totalNet.toLocaleString()}`);
    alert('Payroll posted to the General Ledger.');
    renderFinance();
  };
}

function renderPayrollSettingsTab(body, payrollSettings, canEdit){
  body.innerHTML = `
    <div class="panel">
      <h2>Statutory Settings</h2>
      <div class="empty-note">&#9888;&nbsp; These are starting defaults, not guaranteed current rates. Verify NAPSA/NHIMA rates and PAYE bands against the latest official figures before relying on this for actual statutory filing.</div>
      <div class="field-grid">
        <div class="field"><label>NAPSA rate (%)</label><input type="number" id="psNapsaRate" value="${payrollSettings.napsaRate*100}" ${canEdit?'':'disabled'}></div>
        <div class="field"><label>NHIMA rate (%)</label><input type="number" id="psNhimaRate" value="${payrollSettings.nhimaRate*100}" ${canEdit?'':'disabled'}></div>
      </div>
      <div class="panel-sub" style="margin-top:14px;">PAYE bands (cumulative "up to" gross, and marginal rate for that band)</div>
      <div id="payeBandsWrap">${payrollSettings.payeBands.map((b,i)=>`<div style="display:flex;gap:8px;margin-bottom:6px;">
        <input type="number" class="payeBandUpto" data-i="${i}" value="${b.upTo===Infinity?'':b.upTo}" placeholder="Up to (blank = no limit)" style="flex:1;padding:6px 8px;border:1px solid var(--line);border-radius:6px;" ${canEdit?'':'disabled'}>
        <input type="number" class="payeBandRate" data-i="${i}" value="${b.rate*100}" placeholder="Rate %" style="flex:1;padding:6px 8px;border:1px solid var(--line);border-radius:6px;" ${canEdit?'':'disabled'}>
      </div>`).join('')}</div>
      ${canEdit? `<button class="btn sm" id="psSaveBtn" style="margin-top:12px;">Save settings</button>`:''}
    </div>`;
  if(!canEdit) return;
  document.getElementById('psSaveBtn').onclick = async ()=>{
    payrollSettings.napsaRate = (+document.getElementById('psNapsaRate').value||0)/100;
    payrollSettings.nhimaRate = (+document.getElementById('psNhimaRate').value||0)/100;
    payrollSettings.payeBands = Array.from(document.querySelectorAll('.payeBandUpto')).map((el,i)=>({
      upTo: el.value? +el.value : Infinity, rate: (+document.querySelectorAll('.payeBandRate')[i].value||0)/100
    }));
    await DB.set('payrollSettings', payrollSettings);
    await logAction('Updated payroll statutory settings');
    renderFinance();
  };
}

async function renderPayrollHistoryTab(body){
  const history = await DB.get(`payrollHistory:${App.currentTermId}`, []);
  body.innerHTML = `
    <div class="panel">
      <h2>Payroll History &mdash; ${currentTermName()}</h2>
      <div class="table-wrap"><table><thead><tr><th>Date</th><th>Employees</th><th>Gross (K)</th><th>Net Pay (K)</th><th class="left">Posted by</th></tr></thead>
        <tbody>${history.map(h=>`<tr><td class="num">${fmtDate(h.date)}</td><td class="num">${h.employeeCount}</td><td class="num">${h.totalGross.toLocaleString()}</td><td class="num">${h.totalNet.toLocaleString()}</td><td class="left">${h.postedBy}</td></tr>`).join('') || `<tr><td colspan="5" style="text-align:center;padding:16px;color:var(--ink-soft);">No payroll runs posted yet this term.</td></tr>`}</tbody>
      </table></div>
    </div>`;
}
