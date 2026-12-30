/* Data access and normalization for the local School Intelligence engine. */
window.SchoolIntelligenceData = Object.freeze({
  async loadSnapshot(){
    const allTerms=Array.isArray(App.terms) ? App.terms.slice() : [];
    const scanTerms=allTerms.slice(-12);
    if(App.currentTermId && !scanTerms.some(term=>term.id===App.currentTermId)){
      const current=allTerms.find(term=>term.id===App.currentTermId);
      if(current) scanTerms.push(current);
    }
    const [teachers,feeStructures,classTeachers,overallClassTeachers,subjectAllocations]=await Promise.all([
      DB.get('teachers',[]),
      DB.get('feeStructures',{}),
      DB.get('classTeachers',{}),
      DB.get('overallClassTeachers',{}),
      DB.get('subjectAllocations',{})
    ]);
    const safeFeeStructures=feeStructures && typeof feeStructures==='object' ? feeStructures : {};
    const terms=[];
    for(const term of scanTerms){
      const classSnapshots=await Promise.all(CLASS_ORDER.map(async ck=>{
        const [rawStudents,attendanceRecordsRaw,ledgerRaw]=await Promise.all([
          loadClassData(term.id,ck),
          DB.get(`attendance:${term.id}:${ck}`,{}),
          DB.get(`feeLedger:${term.id}:${ck}`,{})
        ]);
        const students=Array.isArray(rawStudents)?rawStudents:[];
        const attendanceRecords=attendanceRecordsRaw && typeof attendanceRecordsRaw==='object' ? attendanceRecordsRaw : {};
        const ledger=ledgerRaw && typeof ledgerRaw==='object' ? ledgerRaw : {};
        const feeList=safeFeeStructures[`${term.id}::${ck}`];
        const charges=Array.isArray(feeList) ? feeList.reduce((total,fee)=>total+(fee && Number.isFinite(+fee.amount)?+fee.amount:0),0) : 0;
        const feeConfigured=Array.isArray(feeList) && feeList.length>0 && charges>0;
        const validDates=Object.keys(attendanceRecords).filter(date=>/^\d{4}-\d{2}-\d{2}$/.test(date)).sort();
        let invalidAttendanceMarks=0,orphanAttendanceMarks=0;
        Object.entries(attendanceRecords).forEach(([date,day])=>{
          if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
          if(!day || typeof day!=='object'){ invalidAttendanceMarks++; return; }
          Object.entries(day).forEach(([index,status])=>{
            const pupilIndex=Number(index);
            if(!Number.isInteger(pupilIndex)||pupilIndex<0||pupilIndex>=students.length) orphanAttendanceMarks++;
            if(status!=='present'&&status!=='absent'&&status!=='late') invalidAttendanceMarks++;
          });
        });
        const invalidFeeStructureRows=Array.isArray(feeList)?feeList.filter(fee=>!fee || fee.amount===undefined || fee.amount==='' || !Number.isFinite(+fee.amount)).length:0;
        const pupils=students.map((student,index)=>{
          if(!student || typeof student!=='object') return null;
          const subjectList=subjectsForStudent(student,ck);
          const computed=computeStudent(student,subjectList,ck);
          const subjects=subjectList.map((code,i)=>({code,label:subjName(code),pct:computed.subjPct[i]}));
          const attendance=[];
          validDates.forEach(date=>{
            const status=attendanceRecords[date] && attendanceRecords[date][index];
            if(status==='present'||status==='absent'||status==='late') attendance.push({date,status});
          });
          const entry=ledger && ledger[student.id] ? ledger[student.id] : {};
          const paid=(Array.isArray(entry.payments)?entry.payments:[]).reduce((total,payment)=>total+(payment && Number.isFinite(+payment.amount)?+payment.amount:0),0);
          const adjustments=Array.isArray(entry.adjustments)?entry.adjustments:[];
          const discounts=adjustments.filter(item=>item && ['discount','waiver','scholarship'].includes(item.type)).reduce((total,item)=>total+(Number.isFinite(+item.amount)?+item.amount:0),0);
          const penalties=adjustments.filter(item=>item && item.type==='penalty').reduce((total,item)=>total+(Number.isFinite(+item.amount)?+item.amount:0),0);
          const netCharges=charges-discounts+penalties;
          const balance=Math.max(0,netCharges-paid);
          return {
            id:student.id || `${ck}:${index}`,
            name:student.name || '',
            admNo:student.admNo || '',
            gender:student.gender || '',
            age:student.dob && typeof ageFromDob==='function' ? ageFromDob(student.dob) : null,
            overall:computed.overall,
            passMark:Calc.passMarkFor(ck),
            subjects,
            attendance,
            fee:{due:feeConfigured?Math.max(0,netCharges):null,collected:feeConfigured?paid:null,outstanding:feeConfigured?balance:null}
          };
        }).filter(Boolean);
        const attendanceExpected=pupils.length*validDates.length;
        let invalidLedgerAmounts=0;
        Object.values(ledger).forEach(entry=>{
          if(!entry || typeof entry!=='object'){ invalidLedgerAmounts++; return; }
          (Array.isArray(entry.payments)?entry.payments:[]).forEach(payment=>{if(!payment || payment.amount===undefined || payment.amount==='' || !Number.isFinite(+payment.amount)) invalidLedgerAmounts++;});
          (Array.isArray(entry.adjustments)?entry.adjustments:[]).forEach(adjustment=>{if(!adjustment || adjustment.amount===undefined || adjustment.amount==='' || !Number.isFinite(+adjustment.amount)) invalidLedgerAmounts++;});
        });
        const billed=pupils.filter(pupil=>pupil.fee.due!==null);
        const feeDue=billed.reduce((total,pupil)=>total+pupil.fee.due,0);
        const feeCollected=billed.reduce((total,pupil)=>total+pupil.fee.collected,0);
        const feeOutstanding=billed.reduce((total,pupil)=>total+pupil.fee.outstanding,0);
        const feePaidCount=billed.filter(pupil=>pupil.fee.outstanding<=0).length;
        const feeConfiguredPupils=feeConfigured?students.length:0;
        const fees={
          configured:feeConfigured,
          configuredCharge:feeConfigured?charges:null,
          billedPupils:billed.length,
          feeDue,
          feeCollected,
          feeOutstanding,
          feeCollectionRate:feeDue>0?Math.round(feeCollected/feeDue*1000)/10:null,
          paidCount:feePaidCount,
          owingCount:billed.length-feePaidCount,
          coveragePupils:feeConfiguredPupils
        };
        return {key:ck,pupils,attendanceExpected,attendanceRegisterDays:validDates.length,fees,quality:{invalidAttendanceMarks,orphanAttendanceMarks,invalidFeeStructureRows,invalidLedgerAmounts}};
      }));
      const [transactionsRaw,payrollRaw,invoicesRaw,budgetRaw]=await Promise.all([
        DB.get(`financeTransactions:${term.id}`,[]),
        DB.get(`payrollHistory:${term.id}`,[]),
        DB.get(`supplierInvoices:${term.id}`,[]),
        DB.get(`financeBudget:${term.id}`,{})
      ]);
      const transactions=Array.isArray(transactionsRaw)?transactionsRaw:[];
      const payrollHistory=Array.isArray(payrollRaw)?payrollRaw:[];
      const supplierInvoices=Array.isArray(invoicesRaw)?invoicesRaw:[];
      const budget=budgetRaw && typeof budgetRaw==='object' && !Array.isArray(budgetRaw) ? budgetRaw : {};
      const invalidFinanceTransactions=transactions.filter(item=>!item || typeof item!=='object' || !['income','expense'].includes(item.type) || item.amount===undefined || item.amount==='' || !Number.isFinite(+item.amount)).length;
      const invalidPayrollRecords=payrollHistory.filter(run=>!run || typeof run!=='object' || run.totalGross===undefined || run.totalGross==='' || !Number.isFinite(+run.totalGross) || +run.totalGross<0).length;
      const invalidSupplierInvoices=supplierInvoices.filter(invoice=>!invoice || typeof invoice!=='object' || invoice.amount===undefined || invoice.amount==='' || !Number.isFinite(+invoice.amount) || +invoice.amount<0).length;
      const invalidBudgetRows=Object.entries(budget).filter(([,amount])=>amount==='' || !Number.isFinite(+amount) || +amount<0).length;
      const feeClasses=classSnapshots.filter(classRecord=>classRecord.fees.configured);
      const billedPupils=feeClasses.reduce((total,classRecord)=>total+classRecord.fees.billedPupils,0);
      const totalPupils=classSnapshots.reduce((total,classRecord)=>total+classRecord.pupils.length,0);
      const feeDue=feeClasses.reduce((total,classRecord)=>total+classRecord.fees.feeDue,0);
      const feeCollected=feeClasses.reduce((total,classRecord)=>total+classRecord.fees.feeCollected,0);
      const feeOutstanding=feeClasses.reduce((total,classRecord)=>total+classRecord.fees.feeOutstanding,0);
      const otherIncome=(Array.isArray(transactions)?transactions:[]).filter(item=>item && item.type==='income').reduce((total,item)=>total+(Number.isFinite(+item.amount)?+item.amount:0),0);
      const expenditure=(Array.isArray(transactions)?transactions:[]).filter(item=>item && item.type==='expense').reduce((total,item)=>total+(Number.isFinite(+item.amount)?+item.amount:0),0);
      const payrollCost=payrollHistory.filter(run=>run && Number.isFinite(+run.totalGross) && +run.totalGross>=0).reduce((total,run)=>total+(+run.totalGross||0),0);
      const unpaidInvoices=supplierInvoices.filter(invoice=>invoice && String(invoice.status||'Unpaid').toLowerCase()!=='paid' && Number.isFinite(+invoice.amount) && +invoice.amount>=0);
      const supplierPayables=unpaidInvoices.reduce((total,invoice)=>total+(+invoice.amount||0),0);
      const actualByCategory={};
      transactions.filter(item=>item && item.type==='expense' && Number.isFinite(+item.amount)).forEach(item=>actualByCategory[item.category]=(actualByCategory[item.category]||0)+(+item.amount||0));
      const budgetRows=Object.entries(budget).filter(([,amount])=>Number.isFinite(+amount)&&+amount>=0);
      const budgetTotal=budgetRows.reduce((total,[,amount])=>total+(+amount||0),0);
      const budgetActual=budgetRows.reduce((total,[category])=>total+(actualByCategory[category]||0),0);
      terms.push({
        id:term.id,
        name:term.name,
        classes:classSnapshots,
        attendanceExpected:classSnapshots.reduce((total,classRecord)=>total+classRecord.attendanceExpected,0),
        recordQuality:{
          invalidAttendanceMarks:classSnapshots.reduce((total,classRecord)=>total+classRecord.quality.invalidAttendanceMarks,0),
          orphanAttendanceMarks:classSnapshots.reduce((total,classRecord)=>total+classRecord.quality.orphanAttendanceMarks,0),
          invalidFeeStructureRows:classSnapshots.reduce((total,classRecord)=>total+classRecord.quality.invalidFeeStructureRows,0),
          invalidLedgerAmounts:classSnapshots.reduce((total,classRecord)=>total+classRecord.quality.invalidLedgerAmounts,0),
          invalidFinanceTransactions,
          invalidPayrollRecords,
          invalidSupplierInvoices,
          invalidBudgetRows
        },
        finance:{
          feeDue:feeClasses.length?feeDue:null,
          feeCollected:feeClasses.length?feeCollected:null,
          feeOutstanding:feeClasses.length?feeOutstanding:null,
          feeCollectionRate:feeDue>0?Math.round(feeCollected/feeDue*1000)/10:null,
          billedPupils,
          feeCoveragePct:totalPupils?Math.round(billedPupils/totalPupils*1000)/10:null,
          feeConfiguredClasses:feeClasses.length,
          otherIncome,expenditure,
          transactionCount:transactions.length,
          payrollCost,
          payrollRunCount:payrollHistory.length,
          supplierPayables,
          unpaidSupplierInvoices:unpaidInvoices.length,
          supplierInvoiceCount:supplierInvoices.length,
          budgetTotal,
          budgetActual,
          budgetUtilization:budgetTotal>0?Math.round(budgetActual/budgetTotal*1000)/10:null,
          quality:{configuredClasses:feeClasses.length,totalClasses:classSnapshots.length}
        }
      });
    }
    return {
      currentTermId:App.currentTermId,
      terms,
      teachers:Array.isArray(teachers)?teachers:[],
      teacherAllocation:{
        classTeachers:classTeachers||{},
        overallClassTeachers:overallClassTeachers||{},
        subjectAllocations:subjectAllocations||{}
      }
    };
  }
});
