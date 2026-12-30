/*
 * Local, deterministic School Intelligence analytics.
 *
 * This file is intentionally independent of the database and DOM. It accepts a
 * normalized snapshot from school-intelligence-data.js and returns measurements,
 * trends, data quality notes, health indicators and evidence-based recommendations.
 */
(function(root){
  'use strict';

  const DEFAULT_CONFIG = Object.freeze({
    version: 1,
    selectedPlan: 'spark',
    typicalClassSize: 40,
    attendanceTarget: 90,
    ratioTarget: 35,
    feeCollectionTarget: 90,
    subjectTrendPoints: 5,
    passRateTrendPoints: 5,
    attendanceTrendPoints: 5,
    genderShareChangePoints: 10,
    termChangePercent: 10,
    financeExpenseChangePercent: 20,
    associationStrength: 0.3,
    classPassRateAlert: 50,
    minimumAttendanceMarks: 3,
    minimumCorrelationSample: 5,
    enabledInsights: Object.freeze({ academic:true, attendance:true, enrollment:true, staffing:true, finance:true }),
    cloud: Object.freeze({ functionName:'schoolIntelligenceInsights', prepared:false })
  });

  const clamp = (value, min, max) => Math.max(min, Math.min(max, Number.isFinite(+value) ? +value : min));
  const configuredNumber = (value, fallback, min, max) => value === undefined || value === null || value === '' ? fallback : clamp(value,min,max);
  const round1 = value => Math.round((+value || 0) * 10) / 10;
  const average = values => {
    const usable = values.filter(value => Number.isFinite(value));
    return usable.length ? round1(usable.reduce((sum, value) => sum + value, 0) / usable.length) : null;
  };
  const sum = values => values.reduce((total, value) => total + (Number.isFinite(value) ? value : 0), 0);
  const isFiniteNumber = value => typeof value === 'number' && Number.isFinite(value);
  const validStatus = value => value === 'present' || value === 'late' || value === 'absent';
  const safeArray = value => Array.isArray(value) ? value : [];

  function normalizeConfig(saved){
    const src = saved && typeof saved === 'object' ? saved : {};
    const insights = Object.assign({}, DEFAULT_CONFIG.enabledInsights, src.enabledInsights || {});
    const cloud = Object.assign({}, DEFAULT_CONFIG.cloud, src.cloud || {});
    return {
      version: DEFAULT_CONFIG.version,
      selectedPlan: src.selectedPlan === 'blaze' ? 'blaze' : 'spark',
      typicalClassSize: Math.round(configuredNumber(src.typicalClassSize, DEFAULT_CONFIG.typicalClassSize, 5, 200)),
      attendanceTarget: round1(configuredNumber(src.attendanceTarget, DEFAULT_CONFIG.attendanceTarget, 1, 100)),
      ratioTarget: Math.round(configuredNumber(src.ratioTarget, DEFAULT_CONFIG.ratioTarget, 1, 200)),
      feeCollectionTarget: round1(configuredNumber(src.feeCollectionTarget, DEFAULT_CONFIG.feeCollectionTarget, 1, 100)),
      subjectTrendPoints: round1(configuredNumber(src.subjectTrendPoints, DEFAULT_CONFIG.subjectTrendPoints, 1, 50)),
      passRateTrendPoints: round1(configuredNumber(src.passRateTrendPoints, DEFAULT_CONFIG.passRateTrendPoints, 1, 50)),
      attendanceTrendPoints: round1(configuredNumber(src.attendanceTrendPoints, DEFAULT_CONFIG.attendanceTrendPoints, 1, 50)),
      genderShareChangePoints: round1(configuredNumber(src.genderShareChangePoints, DEFAULT_CONFIG.genderShareChangePoints, 1, 50)),
      termChangePercent: round1(configuredNumber(src.termChangePercent, DEFAULT_CONFIG.termChangePercent, 1, 100)),
      financeExpenseChangePercent: round1(configuredNumber(src.financeExpenseChangePercent, DEFAULT_CONFIG.financeExpenseChangePercent, 1, 100)),
      associationStrength: round1(configuredNumber(src.associationStrength, DEFAULT_CONFIG.associationStrength, 0.1, 0.9)),
      classPassRateAlert: round1(configuredNumber(src.classPassRateAlert, DEFAULT_CONFIG.classPassRateAlert, 1, 100)),
      minimumAttendanceMarks: Math.round(configuredNumber(src.minimumAttendanceMarks, DEFAULT_CONFIG.minimumAttendanceMarks, 1, 60)),
      minimumCorrelationSample: Math.round(configuredNumber(src.minimumCorrelationSample, DEFAULT_CONFIG.minimumCorrelationSample, 3, 500)),
      enabledInsights: Object.fromEntries(Object.keys(DEFAULT_CONFIG.enabledInsights).map(key => [key, insights[key] !== false])),
      cloud: {
        functionName: /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(String(cloud.functionName || ''))
          ? String(cloud.functionName) : DEFAULT_CONFIG.cloud.functionName,
        prepared: cloud.prepared === true
      }
    };
  }

  function correlation(pairs){
    if(pairs.length < 3) return null;
    const xMean = pairs.reduce((total, pair) => total + pair.x, 0) / pairs.length;
    const yMean = pairs.reduce((total, pair) => total + pair.y, 0) / pairs.length;
    let numerator = 0, xSum = 0, ySum = 0;
    pairs.forEach(pair => {
      const xDiff = pair.x - xMean, yDiff = pair.y - yMean;
      numerator += xDiff * yDiff;
      xSum += xDiff * xDiff;
      ySum += yDiff * yDiff;
    });
    const denominator = Math.sqrt(xSum * ySum);
    return denominator ? round1(numerator / denominator) : null;
  }

  function normalizeTermRecords(term){
    const seenIds=new Set();
    let duplicatePupilRecords=0, malformedPupilRecords=0;
    const classes=safeArray(term && term.classes).filter(classRecord=>classRecord && typeof classRecord==='object').map(classRecord=>{
      const pupils=[];
      safeArray(classRecord.pupils).forEach(pupil=>{
        if(!pupil || typeof pupil!=='object'){ malformedPupilRecords++; return; }
        const id=String(pupil && pupil.id || '');
        if(id && seenIds.has(id)){ duplicatePupilRecords++; return; }
        if(id) seenIds.add(id);
        pupils.push(Object.assign({},pupil,{
          subjects:safeArray(pupil.subjects).filter(subject=>subject && typeof subject==='object'),
          attendance:safeArray(pupil.attendance).filter(mark=>mark && typeof mark==='object')
        }));
      });
      const days=+classRecord.attendanceRegisterDays;
      return Object.assign({},classRecord,{pupils,attendanceExpected:Number.isFinite(days)?pupils.length*days:+classRecord.attendanceExpected||0});
    });
    return Object.assign({},term,{classes,duplicatePupilRecords,malformedPupilRecords,attendanceExpected:classes.reduce((total,classRecord)=>total+(+classRecord.attendanceExpected||0),0)});
  }

  function termSummary(term){
    const classes = safeArray(term && term.classes);
    const pupils = classes.flatMap(classRecord => safeArray(classRecord.pupils));
    const graded = pupils.filter(pupil => isFiniteNumber(pupil.overall));
    const attendanceMarks = pupils.flatMap(pupil => safeArray(pupil.attendance)).filter(mark => validStatus(mark.status));
    const subjectMap = {};
    classes.forEach(classRecord => safeArray(classRecord.pupils).forEach(pupil => {
      safeArray(pupil.subjects).forEach(subject => {
        if(!isFiniteNumber(subject.pct)) return;
        const entry = subjectMap[subject.code] || (subjectMap[subject.code] = {label:subject.label || subject.code, scores:[]});
        entry.scores.push(subject.pct);
      });
    }));
    const finance = term && term.finance ? term.finance : {};
    const pupilFees=pupils.filter(pupil=>pupil.fee && isFiniteNumber(pupil.fee.due));
    const feeConfiguredClasses=classes.filter(classRecord=>classRecord.fees && classRecord.fees.configured===true).length;
    const feeDue=pupilFees.length ? round1(sum(pupilFees.map(pupil=>pupil.fee.due))) : finance.feeDue;
    const feeCollected=pupilFees.length ? round1(sum(pupilFees.map(pupil=>pupil.fee.collected))) : finance.feeCollected;
    const feeOutstanding=pupilFees.length ? round1(sum(pupilFees.map(pupil=>pupil.fee.outstanding))) : finance.feeOutstanding;
    const feeCollectionRate=isFiniteNumber(feeDue) && feeDue>0 && isFiniteNumber(feeCollected) ? round1(feeCollected/feeDue*100) : null;
    const gender = {male:0, female:0, unspecified:0};
    pupils.forEach(pupil => {
      const value = String(pupil.gender || '').trim().toLowerCase();
      if(value === 'm' || value === 'male') gender.male++;
      else if(value === 'f' || value === 'female') gender.female++;
      else gender.unspecified++;
    });
    const pass = graded.filter(pupil => pupil.overall >= (+pupil.passMark || 50)).length;
    return {
      termId: term.id,
      term: term.name || String(term.id || ''),
      pupils: pupils.length,
      avg: average(graded.map(pupil => pupil.overall)),
      passRate: graded.length ? round1(pass / graded.length * 100) : null,
      scoreCoveragePct:pupils.length ? round1(graded.length/pupils.length*100) : null,
      attendanceMarkCount: attendanceMarks.length,
      attendanceCoverage: term.attendanceExpected ? round1(attendanceMarks.length / term.attendanceExpected * 100) : null,
      attRate: attendanceMarks.length ? round1(attendanceMarks.filter(mark => mark.status === 'present' || mark.status === 'late').length / attendanceMarks.length * 100) : null,
      male:gender.male, female:gender.female, unspecifiedGender:gender.unspecified,
      maleSharePct:pupils.length ? round1(gender.male/pupils.length*100) : null,
      femaleSharePct:pupils.length ? round1(gender.female/pupils.length*100) : null,
      genderCoveragePct:pupils.length ? round1((gender.male+gender.female)/pupils.length*100) : null,
      feeDue:isFiniteNumber(feeDue) ? feeDue : null,
      feeCollected:isFiniteNumber(feeCollected) ? feeCollected : null,
      feeOutstanding:isFiniteNumber(feeOutstanding) ? feeOutstanding : null,
      feeCollectionRate,
      billedPupils:pupilFees.length || (+finance.billedPupils || 0),
      feeCoveragePct:pupils.length ? round1((pupilFees.length || (+finance.billedPupils || 0))/pupils.length*100) : null,
      feeConfiguredClasses:feeConfiguredClasses || (+finance.feeConfiguredClasses || 0),
      feeClassCoveragePct:classes.length ? round1((feeConfiguredClasses || (+finance.feeConfiguredClasses || 0))/classes.length*100) : null,
      otherIncome:isFiniteNumber(finance.otherIncome) ? finance.otherIncome : 0,
      expenditure:isFiniteNumber(finance.expenditure) ? finance.expenditure : 0,
      financeTransactionCount:+finance.transactionCount||0,
      payrollCost:isFiniteNumber(finance.payrollCost)?finance.payrollCost:0,
      payrollRunCount:+finance.payrollRunCount||0,
      supplierPayables:isFiniteNumber(finance.supplierPayables)?finance.supplierPayables:0,
      unpaidSupplierInvoices:+finance.unpaidSupplierInvoices||0,
      supplierInvoiceCount:+finance.supplierInvoiceCount||0,
      budgetTotal:isFiniteNumber(finance.budgetTotal)?finance.budgetTotal:0,
      budgetActual:isFiniteNumber(finance.budgetActual)?finance.budgetActual:0,
      budgetUtilization:isFiniteNumber(finance.budgetUtilization)?finance.budgetUtilization:null,
      recordedIncome:(isFiniteNumber(feeCollected) ? feeCollected : 0) + (isFiniteNumber(finance.otherIncome) ? finance.otherIncome : 0),
      duplicatePupilRecords:+term.duplicatePupilRecords || 0,
      malformedPupilRecords:+term.malformedPupilRecords || 0,
      recordQuality:term.recordQuality || {},
      subjects:subjectMap,
      financeQuality:finance.quality || {}
    };
  }

  function analyze(snapshot, savedConfig){
    const config = normalizeConfig(savedConfig);
    const terms = safeArray(snapshot && snapshot.terms).filter(term=>term && typeof term==='object').map(term => {
      const normalized=normalizeTermRecords(term);
      return Object.assign({},termSummary(normalized),{raw:normalized});
    });
    let current = terms.find(term => term.termId === (snapshot && snapshot.currentTermId));
    if(!current && terms.length) current = terms[terms.length - 1];
    const currentRaw = current ? current.raw : {classes:[], finance:{}};
    const classes = safeArray(currentRaw.classes);
    const teachers = safeArray(snapshot && snapshot.teachers).filter(teacher=>teacher && typeof teacher==='object');
    const activeTeachers = teachers.filter(teacher => !String(teacher.status || 'active').trim() || String(teacher.status || 'active').trim().toLowerCase()==='active');
    const pupils = classes.flatMap(classRecord => safeArray(classRecord.pupils).map(pupil => Object.assign({classKey:classRecord.key}, pupil)));
    const graded = pupils.filter(pupil => isFiniteNumber(pupil.overall));
    const male = pupils.filter(pupil => ['m','male'].includes(String(pupil.gender || '').trim().toLowerCase())).length;
    const female = pupils.filter(pupil => ['f','female'].includes(String(pupil.gender || '').trim().toLowerCase())).length;
    const ageList = pupils.map(pupil => pupil.age).filter(isFiniteNumber).filter(age => age >= 0 && age <= 120);
    const passCount = graded.filter(pupil => pupil.overall >= (+pupil.passMark || 50)).length;
    const currentAttendance = pupils.flatMap(pupil => safeArray(pupil.attendance)).filter(mark => validStatus(mark.status));

    const byClass = classes.map(classRecord => {
      const classPupils = safeArray(classRecord.pupils);
      const classGraded = classPupils.filter(pupil => isFiniteNumber(pupil.overall));
      const classPassCount = classGraded.filter(pupil => pupil.overall >= (+pupil.passMark || 50)).length;
      const classMarks = classPupils.flatMap(pupil => safeArray(pupil.attendance)).filter(mark => validStatus(mark.status));
      const expected = (+classRecord.attendanceExpected || 0);
      const avg = average(classGraded.map(pupil => pupil.overall));
      const attRate = classMarks.length ? round1(classMarks.filter(mark => mark.status === 'present' || mark.status === 'late').length / classMarks.length * 100) : null;
      const passRate = classGraded.length ? round1(classPassCount / classGraded.length * 100) : null;
      const configured = classRecord.fees && classRecord.fees.configured === true;
      const classAvgPassMark = average(classGraded.map(pupil => +pupil.passMark).filter(Number.isFinite)) || 50;
      return {
        ck:classRecord.key, count:classPupils.length, avg, pass:classPassCount,
        fail:classGraded.length-classPassCount, passRate, attRate,
        attCoverage:expected ? round1(classMarks.length / expected * 100) : null,
        attMarks:classMarks.length, overcrowded:classPupils.length > config.typicalClassSize,
        passMark:classAvgPassMark,
        fees:configured ? Object.assign({}, classRecord.fees) : null,
        feeCollectionRate:configured ? classRecord.fees.collectionRate : null
      };
    });

    const subjectAvg = {}, subjectByClass = {};
    classes.forEach(classRecord => safeArray(classRecord.pupils).forEach(pupil => safeArray(pupil.subjects).forEach(subject => {
      if(!isFiniteNumber(subject.pct)) return;
      const code = String(subject.code || subject.label || 'unknown');
      const entry = subjectAvg[code] || (subjectAvg[code] = {label:subject.label || code, vals:[]});
      entry.vals.push(subject.pct);
      const classEntry = subjectByClass[code] || (subjectByClass[code] = {});
      const classVals = classEntry[classRecord.key] || (classEntry[classRecord.key] = []);
      classVals.push(subject.pct);
    })));

    const subjectTrends = {};
    const subjectCodes=new Set(terms.flatMap(term=>Object.keys(term.subjects)));
    subjectCodes.forEach(code=>{
      const first=terms.find(term=>term.subjects[code]);
      subjectTrends[code]={
        code,
        label:first ? first.subjects[code].label : code,
        points:terms.map(term=>{
          const result=term.subjects[code];
          return {termId:term.termId,term:term.term,avg:result?average(result.scores):null,pupils:result?result.scores.length:0};
        })
      };
    });
    const significantSubjectChanges = [];
    Object.values(subjectTrends).forEach(subject => {
      const points = subject.points;
      if(points.length < 2) return;
      const previous = points[points.length-2], latest = points[points.length-1];
      if(previous.avg===null || latest.avg===null) return;
      const change = round1(latest.avg - previous.avg);
      if(Math.abs(change) >= config.subjectTrendPoints){
        significantSubjectChanges.push({code:subject.code,label:subject.label,previous,latest,change,direction:change>0?'improved':'declined'});
      }
    });
    significantSubjectChanges.sort((a,b)=>a.change-b.change);

    const termSeries = terms.map(({raw, ...summary}) => summary);
    const lastTwo = termSeries.slice(-2);
    const enrollmentChange = lastTwo.length === 2 && lastTwo[0].pupils > 0 && lastTwo[1].pupils > 0
      ? round1((lastTwo[1].pupils-lastTwo[0].pupils)/lastTwo[0].pupils*100) : null;
    const genderTrend = termSeries.map(term => ({term:term.term, termId:term.termId, male:term.male, female:term.female, unspecified:term.unspecifiedGender, maleSharePct:term.maleSharePct, femaleSharePct:term.femaleSharePct}));

    const attendancePairs = [];
    pupils.forEach(pupil => {
      const marks = safeArray(pupil.attendance).filter(mark => validStatus(mark.status));
      if(marks.length < config.minimumAttendanceMarks || !isFiniteNumber(pupil.overall)) return;
      const rate = round1(marks.filter(mark => mark.status === 'present' || mark.status === 'late').length / marks.length * 100);
      attendancePairs.push({x:rate,y:pupil.overall,attendanceRate:rate,score:pupil.overall, name:pupil.name || '', classKey:pupil.classKey || ''});
    });
    const attendanceCorrelationValue = attendancePairs.length >= config.minimumCorrelationSample ? correlation(attendancePairs) : null;
    const attendanceSampleEnough=attendancePairs.length>=config.minimumCorrelationSample;
    const attendanceAcademicRelationship = {
      pairs:attendancePairs,
      sampleSize:attendancePairs.length,
      correlation:attendanceCorrelationValue,
      sufficient:attendanceSampleEnough && attendanceCorrelationValue !== null,
      interpretation:!attendanceSampleEnough ? 'Insufficient paired attendance and score data to estimate an association.'
        : attendanceCorrelationValue === null ? 'Association cannot be estimated because the paired attendance or score values have no variation.'
        : attendanceCorrelationValue > 0.2 ? 'Higher attendance co-occurs with higher scores in this sample.'
        : attendanceCorrelationValue < -0.2 ? 'Higher attendance co-occurs with lower scores in this sample.'
        : 'No clear linear attendance and score association appears in this sample.'
    };

    const allocation = snapshot && snapshot.teacherAllocation ? snapshot.teacherAllocation : {};
    const classTeachers = allocation.classTeachers || {};
    const subjectAllocations = allocation.subjectAllocations || {};
    const activeNames = new Set(activeTeachers.map(teacher => String(teacher.name || '').trim()).filter(Boolean));
    const classAllocations = classes.map(classRecord => {
      const name = String(classTeachers[classRecord.key] || '').trim();
      const assigned = !!name && activeNames.has(name);
      const classRow = byClass.find(row => row.ck === classRecord.key);
      return {classKey:classRecord.key, name, assigned, pupils:classRow ? classRow.count : 0};
    });
    const assignedClasses = classAllocations.filter(row=>row.assigned).length;
    const subjectAllocationCount = Object.keys(subjectAllocations).filter(key=>activeNames.has(String(subjectAllocations[key] || '').trim())).length;

    const finance = current ? {
      feeDue:current.feeDue, feeCollected:current.feeCollected, feeOutstanding:current.feeOutstanding,
      feeCollectionRate:current.feeCollectionRate, billedPupils:current.billedPupils,
      feeCoveragePct:current.feeCoveragePct, feeConfiguredClasses:current.feeConfiguredClasses,
      feeClassCoveragePct:classes.length ? round1(current.feeConfiguredClasses / classes.length * 100) : null,
      otherIncome:current.otherIncome, expenditure:current.expenditure, transactionCount:current.financeTransactionCount,
      payrollCost:current.payrollCost, payrollRunCount:current.payrollRunCount,
      supplierPayables:current.supplierPayables, unpaidSupplierInvoices:current.unpaidSupplierInvoices, supplierInvoiceCount:current.supplierInvoiceCount,
      budgetTotal:current.budgetTotal, budgetActual:current.budgetActual, budgetUtilization:current.budgetUtilization,
      recordedIncome:round1((current.feeCollected===null?0:current.feeCollected)+current.otherIncome),
      revenue:round1((current.feeCollected===null?0:current.feeCollected)+current.otherIncome),
      financeQuality:current.financeQuality
    } : {feeDue:null, feeCollected:null, feeOutstanding:null, feeCollectionRate:null, billedPupils:0, feeCoveragePct:null, feeConfiguredClasses:0, feeClassCoveragePct:null, otherIncome:0, expenditure:0, transactionCount:0, payrollCost:0, payrollRunCount:0, supplierPayables:0, unpaidSupplierInvoices:0, supplierInvoiceCount:0, budgetTotal:0, budgetActual:0, budgetUtilization:null, recordedIncome:0, revenue:0, financeQuality:{}};

    const riskyClasses = [];
    byClass.forEach(row => {
      if(row.overcrowded) riskyClasses.push({ck:row.ck, reason:`${row.count} pupils exceeds the configured planning capacity of ${config.typicalClassSize} per class.`, severity:'Medium'});
      if(row.avg !== null && row.avg < row.passMark) riskyClasses.push({ck:row.ck, reason:`Class average (${row.avg}%) is below its ${row.passMark}% pass mark.`, severity:'High'});
      if(row.attRate !== null && row.attRate < config.attendanceTarget) riskyClasses.push({ck:row.ck, reason:`Attendance rate (${row.attRate}%) is below the configured ${config.attendanceTarget}% target.`, severity:'Medium'});
    });
    const riskyPupils = [];
    pupils.forEach(pupil => {
      const reasons = [];
      if(isFiniteNumber(pupil.overall) && pupil.overall < (+pupil.passMark || 50)) reasons.push(`Overall ${pupil.overall}% is below the ${+pupil.passMark || 50}% pass mark`);
      const marks = safeArray(pupil.attendance).filter(mark => validStatus(mark.status));
      if(marks.length >= config.minimumAttendanceMarks){
        const rate = round1(marks.filter(mark => mark.status === 'present' || mark.status === 'late').length / marks.length * 100);
        if(rate < config.attendanceTarget) reasons.push(`Attendance ${rate}% is below target`);
      }
      if(reasons.length) riskyPupils.push({name:pupil.name || '—',admNo:pupil.admNo || '—',ck:pupil.classKey,reasons});
    });

    const missingGender = pupils.length - male - female;
    const scoredSubjectCount = Object.values(subjectAvg).reduce((total, subject)=>total+subject.vals.length,0);
    const scoredPupils = graded.length;
    const recordQuality=currentRaw.recordQuality || {};
    const dataQuality = {
      termsScanned:terms.length,
      scoreCoveragePct:pupils.length ? round1(scoredPupils/pupils.length*100) : null,
      attendanceMarkCount:currentAttendance.length,
      attendanceExpectedCount:+(currentRaw.attendanceExpected || 0),
      attendanceCoveragePct:+(currentRaw.attendanceExpected || 0) ? round1(currentAttendance.length/currentRaw.attendanceExpected*100) : null,
      genderUnspecified:missingGender,
      genderCoveragePct:pupils.length ? round1((pupils.length-missingGender)/pupils.length*100) : null,
      feeConfiguredClasses:finance.feeConfiguredClasses,
      feeClassCoveragePct:finance.feeClassCoveragePct,
      feeCoveragePct:finance.feeCoveragePct,
      subjectScores:scoredSubjectCount,
      duplicatePupilRecords:current ? current.duplicatePupilRecords : 0,
      malformedPupilRecords:current ? current.malformedPupilRecords : 0,
      invalidAttendanceMarks:+recordQuality.invalidAttendanceMarks||0,
      orphanAttendanceMarks:+recordQuality.orphanAttendanceMarks||0,
      invalidFeeStructureRows:+recordQuality.invalidFeeStructureRows||0,
      invalidLedgerAmounts:+recordQuality.invalidLedgerAmounts||0,
      invalidFinanceTransactions:+recordQuality.invalidFinanceTransactions||0,
      invalidPayrollRecords:+recordQuality.invalidPayrollRecords||0,
      invalidSupplierInvoices:+recordQuality.invalidSupplierInvoices||0,
      invalidBudgetRows:+recordQuality.invalidBudgetRows||0,
      financeTransactionCount:current ? current.financeTransactionCount : 0,
      warnings:[]
    };
    if(!pupils.length) dataQuality.warnings.push('No pupil records were found for the current term.');
    if(!graded.length) dataQuality.warnings.push('No valid academic scores were available for the current term.');
    else if(dataQuality.scoreCoveragePct<100) dataQuality.warnings.push(`Valid overall scores are present for ${dataQuality.scoreCoveragePct}% of current-term pupil records; academic rates use only scored pupils.`);
    if(current && current.duplicatePupilRecords) dataQuality.warnings.push(`${current.duplicatePupilRecords} duplicate pupil identifier record(s) were excluded from current-term totals.`);
    if(current && current.malformedPupilRecords) dataQuality.warnings.push(`${current.malformedPupilRecords} incomplete pupil record(s) were excluded from current-term totals.`);
    if(missingGender) dataQuality.warnings.push(`${missingGender} pupil record(s) have no recognized gender value; they are shown as unspecified.`);
    if(!currentAttendance.length) dataQuality.warnings.push('No marked attendance records were found for the current term; attendance rates and attendance comparisons are omitted.');
    else if(dataQuality.attendanceCoveragePct!==null && dataQuality.attendanceCoveragePct<100) dataQuality.warnings.push(`Only ${dataQuality.attendanceCoveragePct}% of expected register marks are recorded; attendance rates use marked responses only.`);
    if(terms.length < 2) dataQuality.warnings.push('Only one recorded term is available; term-over-term changes cannot be measured.');
    if(terms.length>=2 && (terms[terms.length-2].pupils===0 || terms[terms.length-1].pupils===0)) dataQuality.warnings.push('Enrollment change was omitted because one of the last two terms has no pupil records. Confirm whether that term roster is complete.');
    if(!finance.feeConfiguredClasses) dataQuality.warnings.push('No current-term fee structure was found; collection rates and fee risks cannot be calculated.');
    else if(finance.feeClassCoveragePct < 100) dataQuality.warnings.push(`Fee structures cover ${finance.feeConfiguredClasses} of ${classes.length} current-term classes; collection rate is calculated only over configured classes.`);
    if(finance.feeConfiguredClasses && (!isFiniteNumber(finance.feeDue) || finance.feeDue<=0)) dataQuality.warnings.push('Fee structures exist, but there are no positive billed charges to calculate a collection rate from.');
    if(!dataQuality.financeTransactionCount && !finance.payrollRunCount && !finance.supplierInvoiceCount) dataQuality.warnings.push('No current-term finance transactions, payroll runs or supplier invoices are recorded; only fee ledger indicators are available.');
    if(current && current.duplicatePupilRecords && finance.feeConfiguredClasses) dataQuality.warnings.push('Duplicate pupil records were excluded from fee totals by the analytics engine. Verify the source class lists and ledgers.');
    if(!attendanceAcademicRelationship.sufficient){
      dataQuality.warnings.push(attendanceSampleEnough
        ? 'Attendance and score association could not be estimated because the paired values do not vary.'
        : `Attendance and score association requires at least ${config.minimumCorrelationSample} pupils with ${config.minimumAttendanceMarks} or more marked attendance days and valid scores.`);
    }
    if(dataQuality.invalidAttendanceMarks) dataQuality.warnings.push(`${dataQuality.invalidAttendanceMarks} invalid attendance mark(s) were ignored.`);
    if(dataQuality.orphanAttendanceMarks) dataQuality.warnings.push(`${dataQuality.orphanAttendanceMarks} attendance mark(s) did not match a current pupil index and were ignored.`);
    if(dataQuality.invalidFeeStructureRows) dataQuality.warnings.push(`${dataQuality.invalidFeeStructureRows} invalid fee structure row(s) were ignored.`);
    if(dataQuality.invalidLedgerAmounts) dataQuality.warnings.push(`${dataQuality.invalidLedgerAmounts} invalid payment or adjustment amount(s) were ignored.`);
    if(dataQuality.invalidFinanceTransactions) dataQuality.warnings.push(`${dataQuality.invalidFinanceTransactions} transaction(s) with invalid amounts were excluded from finance totals.`);
    if(dataQuality.invalidPayrollRecords) dataQuality.warnings.push(`${dataQuality.invalidPayrollRecords} payroll record(s) with invalid gross amounts were excluded.`);
    if(dataQuality.invalidSupplierInvoices) dataQuality.warnings.push(`${dataQuality.invalidSupplierInvoices} supplier invoice(s) with invalid amounts were excluded.`);
    if(dataQuality.invalidBudgetRows) dataQuality.warnings.push(`${dataQuality.invalidBudgetRows} invalid budget row(s) were excluded.`);
    const historicalTerms=terms.filter(term=>!current || term.termId!==current.termId);
    historicalTerms.forEach(term=>{
      const label=term.term || 'A recorded term';
      const quality=term.recordQuality || {};
      if(term.duplicatePupilRecords) dataQuality.warnings.push(`${label}: ${term.duplicatePupilRecords} duplicate pupil identifier record(s) were excluded.`);
      if(term.malformedPupilRecords) dataQuality.warnings.push(`${label}: ${term.malformedPupilRecords} incomplete pupil record(s) were excluded.`);
      if(term.scoreCoveragePct!==null && term.scoreCoveragePct<100) dataQuality.warnings.push(`${label}: valid overall scores cover ${term.scoreCoveragePct}% of pupil records.`);
      if(term.genderCoveragePct!==null && term.genderCoveragePct<100) dataQuality.warnings.push(`${label}: recognized gender values cover ${term.genderCoveragePct}% of pupil records; remaining pupils are shown as unspecified.`);
      if(term.attendanceCoverage!==null && term.attendanceCoverage<100) dataQuality.warnings.push(`${label}: attendance register coverage is ${term.attendanceCoverage}%; rates use marked responses only.`);
      if(term.feeClassCoveragePct!==null && term.feeClassCoveragePct<100) dataQuality.warnings.push(`${label}: fee structures cover ${term.feeConfiguredClasses} of ${(term.raw.classes||[]).length} classes.`);
      if(!term.financeTransactionCount) dataQuality.warnings.push(`${label}: no finance transactions are recorded; income and expense indicators reflect available fee ledgers only.`);
      if(quality.invalidAttendanceMarks) dataQuality.warnings.push(`${label}: ${quality.invalidAttendanceMarks} invalid attendance mark(s) were ignored.`);
      if(quality.orphanAttendanceMarks) dataQuality.warnings.push(`${label}: ${quality.orphanAttendanceMarks} attendance mark(s) did not match a pupil index and were ignored.`);
      if(quality.invalidFeeStructureRows) dataQuality.warnings.push(`${label}: ${quality.invalidFeeStructureRows} invalid fee structure row(s) were ignored.`);
      if(quality.invalidLedgerAmounts) dataQuality.warnings.push(`${label}: ${quality.invalidLedgerAmounts} invalid payment or adjustment amount(s) were ignored.`);
      if(quality.invalidFinanceTransactions) dataQuality.warnings.push(`${label}: ${quality.invalidFinanceTransactions} invalid transaction amount(s) were excluded.`);
      if(quality.invalidPayrollRecords) dataQuality.warnings.push(`${label}: ${quality.invalidPayrollRecords} invalid payroll record(s) were excluded.`);
      if(quality.invalidSupplierInvoices) dataQuality.warnings.push(`${label}: ${quality.invalidSupplierInvoices} invalid supplier invoice(s) were excluded.`);
      if(quality.invalidBudgetRows) dataQuality.warnings.push(`${label}: ${quality.invalidBudgetRows} invalid budget row(s) were excluded.`);
    });
    const feeTerms=terms.filter(term=>term.feeConfiguredClasses>0).length;
    if(terms.length>1 && feeTerms<terms.length) dataQuality.warnings.push(`Fee collection trend is based on ${feeTerms} of ${terms.length} scanned terms with configured fee structures; other terms are omitted.`);

    const result = {
      byClass, teachers, activeTeachers, termSeries, subjectAvg, subjectByClass, subjectTrends,
      significantSubjectChanges, riskyPupils, riskyClasses,
      totalPupils:pupils.length, totalMale:male, totalFemale:female, ageList,
      schoolPassRate:graded.length ? round1(passCount/graded.length*100) : null,
      schoolAvg:average(graded.map(pupil=>pupil.overall)),
      pupilTeacherRatio:activeTeachers.length ? round1(pupils.length/activeTeachers.length) : null,
      teacherAllocation:{classAllocations, assignedClasses, unassignedClasses:classAllocations.length-assignedClasses, subjectAllocationCount, activeTeacherCount:activeTeachers.length},
      finance, genderTrend, enrollmentChange,
      attendanceAcademicRelationship, dataQuality, config
    };
    result.recommendations = buildRecommendations(result, config);
    result.health = buildHealthIndex(result, config);
    return result;
  }

  function linearForecast(series){
    const points = safeArray(series).map((value,index)=>({x:index,y:value})).filter(point=>isFiniteNumber(point.y));
    if(points.length < 2) return null;
    const n=points.length, sumX=sum(points.map(point=>point.x)), sumY=sum(points.map(point=>point.y));
    const sumXY=sum(points.map(point=>point.x*point.y)), sumXX=sum(points.map(point=>point.x*point.x));
    const denominator=n*sumXX-sumX*sumX;
    if(!denominator) return null;
    const slope=(n*sumXY-sumX*sumY)/denominator;
    const intercept=(sumY-slope*sumX)/n;
    const nextX=points[points.length-1].x+1, predicted=slope*nextX+intercept;
    const variance=sum(points.map(point=>Math.pow(point.y-(slope*point.x+intercept),2)))/n;
    const band=Math.sqrt(variance);
    return {predicted:round1(predicted),low:round1(predicted-band),high:round1(predicted+band),slope};
  }

  function buildRecommendations(data, config){
    const d=data || {}, cfg=normalizeConfig(config || d.config);
    const recommendations=[];
    const add=(area,level,evidence,action)=>recommendations.push({area,level,evidence,action,text:`${evidence} ${action}`});
    const previous=d.termSeries && d.termSeries.length>=2 ? d.termSeries[d.termSeries.length-2] : null;
    const latest=d.termSeries && d.termSeries.length ? d.termSeries[d.termSeries.length-1] : null;
    if(cfg.enabledInsights.enrollment){
      if(d.enrollmentChange!==null && d.enrollmentChange!==undefined && Math.abs(d.enrollmentChange)>=cfg.termChangePercent && previous && latest){
        if(d.enrollmentChange>0) add('Enrollment','Info',`Enrollment rose ${d.enrollmentChange}% (${previous.pupils} to ${latest.pupils}) between the last two recorded terms.`,`Check the class-capacity and staffing indicators before confirming next-term intake plans.`);
        else add('Enrollment','High',`Enrollment fell ${Math.abs(d.enrollmentChange)}% (${previous.pupils} to ${latest.pupils}) between the last two recorded terms.`,`Review withdrawal and transfer records and contact families through the school's normal follow-up process.`);
      }
      if(d.genderTrend && d.genderTrend.length>=2 && d.dataQuality && d.dataQuality.genderCoveragePct>=90){
        const before=d.genderTrend[d.genderTrend.length-2], after=d.genderTrend[d.genderTrend.length-1];
        if(before.femaleSharePct!==null && after.femaleSharePct!==null && Math.abs(after.femaleSharePct-before.femaleSharePct)>=cfg.genderShareChangePoints){
          add('Enrollment & gender', 'Info', `Female share of enrollment changed ${round1(after.femaleSharePct-before.femaleSharePct)} percentage points from ${before.term} (${before.femaleSharePct}%) to ${after.term} (${after.femaleSharePct}%).`,`Review admissions and retention records by grade to understand where the change occurred.`);
        }
      }
      if(d.totalPupils && d.dataQuality && d.dataQuality.genderCoveragePct < 90) add('Enrollment','Info',`${d.dataQuality.genderUnspecified} of ${d.totalPupils} pupil records lack a recognized gender value.`,`Complete missing profile fields before using gender distribution for planning.`);
    }
    if(cfg.enabledInsights.staffing){
      const ratio=d.pupilTeacherRatio;
      if(ratio!==null && ratio>cfg.ratioTarget){
        const required=Math.ceil((d.totalPupils||0)/cfg.ratioTarget), shortfall=Math.max(0,required-(d.teacherAllocation && d.teacherAllocation.activeTeacherCount || 0));
        const allocation=d.teacherAllocation || {};
        const action=allocation.unassignedClasses>0
          ? `Review the ${allocation.unassignedClasses} class(es) without an active class-teacher assignment before deciding whether recruitment is needed.`
          : `Review staffing needs against the configured ${cfg.ratioTarget}:1 planning target and the school's timetable.`;
        add('Staffing','High',`The pupil-to-active-teacher ratio is ${ratio}:1, above the configured ${cfg.ratioTarget}:1 planning target${shortfall?`; the simple headcount estimate is ${shortfall} additional teacher(s)`:''}.`,action);
      }
      const crowded=(d.byClass||[]).filter(row=>row.count>cfg.typicalClassSize);
      crowded.forEach(row=>add('Resources','Medium',`${row.ck} has ${row.count} pupils, above the configured planning capacity of ${cfg.typicalClassSize}.`,`Review section size, available rooms and timetable capacity before the next intake.`));
      if(d.teacherAllocation && d.teacherAllocation.unassignedClasses>0){
        const examples=d.teacherAllocation.classAllocations.filter(row=>!row.assigned).slice(0,4).map(row=>row.classKey).join(', ');
        add('Staffing','Medium',`${d.teacherAllocation.unassignedClasses} class(es) have no active class-teacher assignment${examples?` (${examples})`:''}.`,`Review the class allocation page and assign available staff where appropriate.`);
      }
    }
    if(cfg.enabledInsights.academic){
      (d.significantSubjectChanges||[]).filter(change=>change.direction==='declined').forEach(change=>add('Academic','High',`${change.label} fell ${Math.abs(change.change)} percentage points from ${change.previous.term} (${change.previous.avg}%, n=${change.previous.pupils}) to ${change.latest.term} (${change.latest.avg}%, n=${change.latest.pupils}).`,`Review the affected grade-level results and plan a focused subject support cycle, then compare the next recorded term.`));
      (d.significantSubjectChanges||[]).filter(change=>change.direction==='improved').forEach(change=>add('Academic','Info',`${change.label} rose ${change.change} percentage points from ${change.previous.term} (${change.previous.avg}%) to ${change.latest.term} (${change.latest.avg}%).`,`Review the teaching practices and learning materials used during this period and consider sharing them with other classes.`));
      Object.entries(d.subjectAvg || {}).forEach(([code,subject])=>{
        const subjectAverage=average(subject.vals || []);
        if(d.schoolAvg!==null && subjectAverage!==null && subjectAverage<d.schoolAvg-cfg.subjectTrendPoints){
          add('Academic','Medium',`${subject.label} averages ${subjectAverage}% across ${(subject.vals||[]).length} scored pupil-subject records, ${round1(d.schoolAvg-subjectAverage)} points below the school average of ${d.schoolAvg}%.`,`Compare the class-level subject results and plan targeted support where the gap is concentrated.`);
        }
      });
      const weak=(d.byClass||[]).filter(row=>row.passRate!==null && row.passRate<cfg.classPassRateAlert);
      weak.forEach(row=>add('Academic','High',`${row.ck} has a pass rate of ${row.passRate}% across ${row.pass+row.fail} pupils with valid scores.`,`Review pupil-level results and schedule targeted support in the subjects contributing most to the shortfall.`));
      if(previous && latest && previous.passRate!==null && latest.passRate!==null && latest.passRate<=previous.passRate-cfg.passRateTrendPoints){
        add('Academic','High',`School pass rate fell ${round1(previous.passRate-latest.passRate)} percentage points from ${previous.term} (${previous.passRate}%) to ${latest.term} (${latest.passRate}%).`,`Review the subject and class trends to locate where the decline is concentrated before setting an intervention plan.`);
      }
    }
    if(cfg.enabledInsights.attendance){
      (d.byClass||[]).filter(row=>row.attRate!==null && row.attRate<cfg.attendanceTarget).forEach(row=>add('Attendance','Medium',`${row.ck} attendance is ${row.attRate}% from ${row.attMarks} marked pupil-days, below the configured ${cfg.attendanceTarget}% target.`,`Review the register history for recurring dates or pupils and follow up through the school's attendance process.`));
      if(previous && latest && previous.attRate!==null && latest.attRate!==null && latest.attRate<=previous.attRate-cfg.attendanceTrendPoints){
        add('Attendance','Medium',`School attendance fell ${round1(previous.attRate-latest.attRate)} percentage points from ${previous.term} (${previous.attRate}%) to ${latest.term} (${latest.attRate}%).`,`Review class-level registers and follow up on recurring absence patterns.`);
      }
      const relationship=d.attendanceAcademicRelationship;
      if(relationship && relationship.sufficient && Math.abs(relationship.correlation)>=cfg.associationStrength){
        const direction=relationship.correlation>0?'higher':'lower';
        add('Attendance & academics','Info',`Among ${relationship.sampleSize} pupils with enough records, attendance and scores show a ${direction} co-occurrence (r=${relationship.correlation}).`,`Review the pupils and classes contributing to both patterns. This is an association in recorded data and does not establish that attendance caused the score pattern.`);
      }
    }
    if(cfg.enabledInsights.finance){
      const f=d.finance || {};
      if(f.feeCollectionRate!==null && f.feeCollectionRate<cfg.feeCollectionTarget){
        add('Finance','High',`Fee collection is ${f.feeCollectionRate}% of ${f.feeDue} in configured charges; ${f.feeOutstanding} remains outstanding across ${f.billedPupils} billed pupils.`,`Review the outstanding ledger by class and apply the school's approved family follow-up and payment-plan process.`);
      }
      if(f.feeCollectionRate===null && !(f.feeConfiguredClasses>0)) add('Finance','Info','No usable fee structure was found for the current term.','Configure term fee structures before using collection rates or arrears as a management indicator.');
      if(f.feeClassCoveragePct!==null && f.feeClassCoveragePct<100) add('Finance','Info',`Fee structures cover ${f.feeConfiguredClasses} of ${(d.byClass||[]).length} current-term classes.`,`Complete or confirm fee setup for the remaining classes before comparing school-wide collection performance.`);
      if(f.feeCollectionRate!==null && f.feeClassCoveragePct===100 && f.expenditure>f.recordedIncome){
        add('Finance','High',`Recorded expenses (${f.expenditure}) exceed recorded fee receipts and other income (${f.recordedIncome}) for the current term.`,`Check transaction completeness and cash-flow timing in Finance before treating this logged gap as an operating deficit.`);
      }
      if(f.unpaidSupplierInvoices>0 && f.supplierPayables>0){
        add('Finance','Medium',`${f.unpaidSupplierInvoices} supplier invoice(s) remain unpaid, totalling ${f.supplierPayables}.`,`Review invoice due dates and schedule payments against the school's cash plan.`);
      }
      if(f.budgetUtilization!==null && f.budgetUtilization>100){
        add('Finance','High',`Recorded expenses for budgeted categories are ${f.budgetUtilization}% of the available term budget (${f.budgetActual} actual against ${f.budgetTotal} budget).`,`Review the categories above budget and update approvals or forecasts through the Finance workflow.`);
      }
      if(previous && latest && previous.expenditure>0 && latest.expenditure>previous.expenditure*(1+cfg.financeExpenseChangePercent/100) && latest.recordedIncome<=previous.recordedIncome){
        add('Finance','Medium',`Logged expenses rose from ${previous.expenditure} to ${latest.expenditure} while recorded income did not increase.`,`Review the largest transaction categories and confirm that current-term income and expenses have both been entered.`);
      }
    }
    if(!recommendations.length){
      const limitations=(d.dataQuality && d.dataQuality.warnings || []).filter(warning=>/no valid|no current|no marked|fee structure|only one recorded/i.test(warning));
      if(!Object.values(cfg.enabledInsights).some(Boolean)) recommendations.push({area:'Configuration',level:'Info',evidence:'Recommendation rules are disabled in the Developer configuration.',action:'Enable the relevant rule areas to receive automatically generated management recommendations.',text:'Recommendation rules are disabled in the Developer configuration. Enable the relevant rule areas to receive automatically generated management recommendations.'});
      else if(limitations.length) recommendations.push({area:'Data coverage',level:'Info',evidence:'Some requested comparisons are not available from the records currently stored.',action:limitations[0],text:`Some requested comparisons are not available from the records currently stored. ${limitations[0]}`});
      else recommendations.push({area:'Review',level:'Info',evidence:'No configured thresholds were exceeded in the available records.',action:'Continue reviewing the term trends and confirm that registers, scores and fee structures are complete.',text:'No configured thresholds were exceeded in the available records. Continue reviewing the term trends and confirm that registers, scores and fee structures are complete.'});
    }
    return recommendations;
  }

  function buildHealthIndex(data, config){
    const d=data || {}, cfg=normalizeConfig(config || d.config), categories=[];
    const add=(label,score,weight)=>{if(isFiniteNumber(score)) categories.push({label,score:round1(clamp(score,0,100)),weight});};
    add('Academic performance',d.schoolPassRate,0.25);
    const latest=d.termSeries && d.termSeries.length ? d.termSeries[d.termSeries.length-1] : null;
    add('Attendance',latest && latest.attRate,0.2);
    if(isFiniteNumber(d.enrollmentChange)) add('Enrollment trend',clamp(50+d.enrollmentChange*2,0,100),0.1);
    if(isFiniteNumber(d.pupilTeacherRatio) && d.pupilTeacherRatio>0) add('Teacher availability',clamp(cfg.ratioTarget/d.pupilTeacherRatio*100,0,100),0.2);
    add('Fee collection',d.finance && d.finance.feeCollectionRate,0.25);
    const totalWeight=categories.reduce((total,category)=>total+category.weight,0);
    const overall=categories.length ? round1(categories.reduce((total,category)=>total+category.score*category.weight/totalWeight,0)) : null;
    return {overall,categories,description:'A weighted summary of available indicators; missing categories are excluded and remaining weights are renormalized. It is a planning aid, not an audited rating.'};
  }

  root.SchoolIntelligenceAnalytics = Object.freeze({
    DEFAULT_CONFIG,
    normalizeConfig,
    analyze,
    linearForecast,
    buildRecommendations,
    buildHealthIndex
  });
})(typeof window !== 'undefined' ? window : globalThis);
