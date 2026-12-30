async function renderReports(){
  const main = document.getElementById('mainArea');
  const visibleExams = await visibleExamsForSession(await loadExams());
  let selectedExam = visibleExams.find(ex=>ex.id === App.rcSelectedExamId) || null;
  if(App.rcSelectedExamId && !selectedExam) App.rcSelectedExamId = '';
  const examMode = !!selectedExam;
  const ck = examMode ? selectedExam.classKey : App.currentClass;
  const termId = examMode ? selectedExam.termId : App.currentTermId;
  const scoreBook = examMode ? await loadExamScores(selectedExam.id) : null;
  let reportExamPair = null;
  if(examMode && ['Mid-Term','End of Term'].includes(selectedExam.type)){
    const matching = visibleExams.filter(ex=>ex.termId===selectedExam.termId && ex.classKey===selectedExam.classKey);
    const midExam = selectedExam.type==='Mid-Term' ? selectedExam : matching.find(ex=>ex.type==='Mid-Term');
    const endExam = selectedExam.type==='End of Term' ? selectedExam : matching.find(ex=>ex.type==='End of Term');
    if(midExam && endExam){
      const [midScoreBook,endScoreBook] = await Promise.all([
        midExam.id===selectedExam.id ? Promise.resolve(scoreBook) : loadExamScores(midExam.id),
        endExam.id===selectedExam.id ? Promise.resolve(scoreBook) : loadExamScores(endExam.id)
      ]);
      reportExamPair = {midExam,endExam,midScoreBook,endScoreBook};
    }
  }
  const savedReportPeriod = ['cat1','cat2','both'].includes(App.rcScorePeriod) ? App.rcScorePeriod : '';
  const reportPeriod = !examMode ? (savedReportPeriod || 'both') : reportExamPair ? (savedReportPeriod || 'both') : selectedExam.type==='Mid-Term' ? 'cat1' : selectedExam.type==='End of Term' ? 'cat2' : 'both';
  if(!examMode || reportExamPair) App.rcScorePeriod = reportPeriod;
  const students = await loadClassData(termId, ck);
  const isExamSitting = !examMode && MOCK_ORDER.includes(ck);
  const tid = 'rcTable';
  const st = TableUI.state(tid, {pageSize:20});
  const computeForReport = (s)=> examMode
    ? computeExamStudent(s, subjectsForStudent(s, ck), ck, selectedExam, scoreBook)
    : computeStudent(s, subjectsForStudent(s, ck), ck);
  const withIdx = students.map((s,i)=>({s,i, c: computeForReport(s)})).filter(r=>matchesSearch(r.s));
  const filtered = TableUI.filterSort(withIdx, st, {searchFields:[x=>x.s.name, x=>x.s.admNo]});
  const pg = TableUI.paginate(filtered, st);
  const title = examMode ? examReportTitle(selectedExam) : 'Report Cards';
  const meta = examMode
    ? `${examEsc(selectedExam.name)} &middot; ${examEsc(classLabel(ck))} &middot; ${examEsc(termDisplayName(termId))}`
    : `<b>${CLASS_LABEL[ck].replace(/&mdash;/g,'-')}</b> &middot; ${currentTermName()}`;

  main.innerHTML = `
    <div class="page-head"><div><h1>${examEsc(title)}</h1><div class="meta">${meta}</div></div>
      <div class="head-actions">
        <label style="font-size:12px;color:var(--ink-soft);display:flex;align-items:center;gap:6px;">Report:
          <select id="rcExamSelect" style="padding:6px 8px;border-radius:7px;border:1px solid var(--line);min-width:260px;">
            <option value="">Legacy Term Report (Mid/End)</option>
            ${visibleExams.map(ex=>`<option value="${ex.id}" ${selectedExam && selectedExam.id===ex.id?'selected':''}>${examEsc(examScoreOptionLabel(ex))}</option>`).join('')}
          </select>
        </label>
        ${!examMode ? `<label style="font-size:12px;color:var(--ink-soft);display:flex;align-items:center;gap:6px;">Class:
          <select id="rcClass" style="padding:6px 8px;border-radius:7px;border:1px solid var(--line);"></select></label>` : ''}
        ${(!examMode || reportExamPair) ? `<label style="font-size:12px;color:var(--ink-soft);display:flex;align-items:center;gap:6px;">Report card marks:
          <select id="rcScorePeriod" style="padding:6px 8px;border-radius:7px;border:1px solid var(--line);">
            <option value="cat1" ${reportPeriod==='cat1'?'selected':''}>Mid</option>
            <option value="cat2" ${reportPeriod==='cat2'?'selected':''}>End</option>
            <option value="both" ${reportPeriod==='both'?'selected':''}>Mid and End</option>
          </select></label>` : ''}
        <button class="btn line sm" id="resetFiltersBtn">Reset filters</button>
        ${isExamSitting? `<button class="btn line sm" id="syncG7Btn">Sync names from Grade 7</button>`:''}
        <button class="btn gold sm" id="printAllBtn">Print all report cards</button>
      </div></div>
    ${examMode ? (reportExamPair ? `<div class="empty-note">&#8505;&nbsp; Mid and End choices use the matching Mid-Term and End of Term exam scores for this class and term. Legacy term score slots are not used.</div>` : `<div class="empty-note">&#8505;&nbsp; This report is generated from the selected exam's saved scores. It does not read or overwrite the legacy Mid/End term score slots.</div>`) : ''}
    ${isExamSitting? `<div class="empty-note">&#8505;&nbsp; ${CLASS_LABEL[ck].replace(/&mdash;/g,'-')} is a Grade 7 Exams sitting. Use "Sync names from Grade 7" to pull the current Grade 7 roster in one go; only the scores differ per sitting.</div>`:''}
    ${!students.length ? `<div class="empty-note">No pupils to show for ${examEsc(classLabel(ck))} in ${examEsc(termDisplayName(termId))}.</div>`:''}
    <div class="panel">
      ${TableUI.toolbarHtml(tid, {placeholder:'Search name, admission no...'})}
      <div class="table-wrap freeze-col"><table>
      <thead><tr><th class="sn-th">SN</th>${TableUI.sortTh(tid,x=>x.s.name,'Name',{cls:'left freeze-name'})}${TableUI.sortTh(tid,x=>x.c.marksObtained,'Marks Obtained')}${TableUI.sortTh(tid,x=>x.c.marksPossible,'Total Marks')}${TableUI.sortTh(tid,x=>x.c.overall,'Overall')}<th>Grade</th><th></th></tr></thead>
      <tbody>${pg.pageRows.map((r)=>{ const s=r.s, c=r.c, i=r.i;
        return `<tr><td class="sn-cell">${i+1}</td><td class="name-cell freeze-name">${examEsc(s.name)}</td><td class="num">${c.marksObtained!==null?c.marksObtained:'-'}</td><td class="num">${c.marksPossible||'-'}</td><td class="num">${c.overall!==null?c.overall+'%':'-'}</td>
        <td><span class="badge grade-${c.grade.cls}">${c.grade.l}</span></td>
        <td><button class="edit-col-btn" data-preview="${i}">Preview &amp; print</button></td></tr>`; }).join('') || `<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--ink-soft);">No pupils match.</td></tr>`}</tbody>
    </table></div>
    ${TableUI.paginationHtml(tid, pg)}
    </div>
    <div id="rcPreviewArea"></div>`;

  optionalChangeTarget('rcExamSelect').onchange = e=>{
    App.rcSelectedExamId = e.target.value;
    const ex = visibleExams.find(x=>x.id === App.rcSelectedExamId);
    if(ex) App.currentClass = ex.classKey;
    renderReports();
  };
  const clsSel = document.getElementById('rcClass');
  if(clsSel){
    clsSel.innerHTML = ALL_CLASS_ORDER.map(k=>`<option value="${k}" ${k===ck?'selected':''}>${CLASS_LABEL[k].replace(/&mdash;/g,'-')}</option>`).join('');
    clsSel.onchange = ()=>{ App.rcSelectedExamId = ''; App.currentClass = clsSel.value; renderReports(); };
  }
  const periodSel = document.getElementById('rcScorePeriod');
  if(periodSel) periodSel.onchange = ()=>{ App.rcScorePeriod = periodSel.value; renderReports(); };
  document.getElementById('resetFiltersBtn').onclick = ()=>{ App.search=''; document.getElementById('globalSearch').value=''; TableUI.resetState(tid); renderReports(); };
  TableUI.wire(tid, renderReports);
  document.querySelectorAll('[data-preview]').forEach(btn=> btn.addEventListener('click', ()=> showReportPreview(ck, [+btn.dataset.preview], selectedExam, scoreBook, termId, reportPeriod, reportExamPair)));
  document.getElementById('printAllBtn').onclick = ()=>{ if(!filtered.length) return; showReportPreview(ck, filtered.map(r=>r.i), selectedExam, scoreBook, termId, reportPeriod, reportExamPair); };
  if(isExamSitting){
    document.getElementById('syncG7Btn').onclick = async ()=>{
      const g7 = await loadClassData(App.currentTermId, 'GRADE 7');
      if(!g7.length){ alert('Grade 7 has no pupils recorded for this term yet.'); return; }
      let added = 0;
      g7.forEach(gs=>{
        if(!students.some(s=> s.name.trim().toLowerCase() === gs.name.trim().toLowerCase())){
          students.push({ id: uid(), name: gs.name, admNo: gs.admNo, gender: gs.gender, optionalSubjects: gs.optionalSubjects||[], scores:{}, teacherComment:'', headComment:'', attendance:'', conduct:'', homework:'', behaviour:'' });
          added++;
        }
      });
      await saveClassData(App.currentTermId, ck);
      await logAction(`Synced ${added} names from Grade 7 into ${CLASS_LABEL[ck]}`);
      alert(`${added} pupil name(s) synced from Grade 7. Scores for this sitting remain independent.`);
      renderReports();
    };
  }
}

function reportCardHtmlBoth(ck, student, posInfo, exam, scoreBook, termId){
  if(exam) return examReportCardHtml(ck, student, posInfo, exam, scoreBook, termId);
  const allSubjects = subjectsForStudent(student, ck);
  const dynamic = DYNAMIC_REPORT_CLASSES.has(ck);
  const subjects = dynamic ? allSubjects.filter(su=>{ const sc=(student.scores&&student.scores[su])||{}; return typeof sc.cat1==='number' || typeof sc.cat2==='number'; }) : allSubjects;
  const useSubjects = subjects.length? subjects : allSubjects;
  const c = computeStudent(student, useSubjects, ck);
  const group = Calc.groupFor(ck);
  const logo = SETTINGS.logoDataUrl ? `<img class="crest-logo" src="${SETTINGS.logoDataUrl}">` : `<div class="crest2">${(SETTINGS.schoolName||'HS').split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase()}</div>`;
  const pos = posInfo || {};
  const totalLabel = c.bestSixMode ? 'Total Marks (Best 6)' : 'Total %';
  const contactBits = [SETTINGS.address, SETTINGS.phone, SETTINGS.email].filter(Boolean);
  return `
    <div class="rc-sheet">
      <div class="rc-head">
        ${logo}
        <h2>${examEsc(SETTINGS.schoolName)}</h2>
        <div class="sub1">${examEsc(SETTINGS.motto)}</div>
        ${contactBits.length? `<div class="sub1">${contactBits.map(examEsc).join(' &middot; ')}</div>` : ''}
        ${SETTINGS.reportHeader? `<div class="sub1">${examEsc(SETTINGS.reportHeader)}</div>`:''}
        <div class="sub2">${examEsc(currentTermName())} &mdash; Pupil Report Card</div>
      </div>
      <div class="rc-meta">
        <div><b>Name:</b> ${examEsc(student.name)}</div><div><b>Class:</b> ${examEsc(CLASS_LABEL[ck].replace(/&mdash;/g,'-'))}</div>
        <div><b>Admission No.:</b> ${examEsc(student.admNo||'-')}</div><div><b>Term:</b> ${examEsc(currentTermName())}</div>
      </div>
      <table class="rc-table">
        <thead><tr><th class="left">Subject</th><th>Mid</th><th>End</th><th>Average (of ${c.maxScore})</th><th>Grade</th><th class="left">Remark</th></tr></thead>
        <tbody>${useSubjects.map((su,si)=>{
          const sc=(student.scores&&student.scores[su])||{}; const raw=c.subjRaw[si]; const pct=c.subjPct[si]; const g=Calc.grade(pct, group);
          return `<tr><td class="left">${examEsc(subjName(su))}</td><td>${sc.cat1??'-'}</td><td>${sc.cat2??'-'}</td><td>${raw!==null?raw:'-'}</td><td>${g.l}</td><td class="left">${examEsc(Calc.remark(pct, group))}</td></tr>`;
        }).join('')}
        ${(()=>{
          let midSum=0, midN=0, endSum=0, endN=0, rawSum=0, rawN=0;
          useSubjects.forEach((su,si)=>{
            const sc=(student.scores&&student.scores[su])||{};
            if(typeof sc.cat1==='number'){ midSum+=sc.cat1; midN++; }
            if(typeof sc.cat2==='number'){ endSum+=sc.cat2; endN++; }
            if(typeof c.subjRaw[si]==='number'){ rawSum+=c.subjRaw[si]; rawN++; }
          });
          const totalPct = c.marksPossible? Calc.round1(c.marksObtained/c.marksPossible*100) : null;
          return `<tr style="font-weight:700;background:#F6EFE1;"><td class="left" colspan="2">Marks Obtained</td><td>${c.marksObtained!==null?c.marksObtained:'-'}</td><td class="left">Total Marks</td><td>${c.marksPossible||'-'}</td><td class="left">${totalPct!==null? totalPct+'%':'-'}</td></tr>
          <tr style="font-style:italic;background:#F6EFE1;"><td class="left">Average</td><td>${midN?Calc.round1(midSum/midN):'-'}</td><td>${endN?Calc.round1(endSum/endN):'-'}</td><td colspan="2">${rawN?Calc.round1(rawSum/rawN):'-'}</td><td class="left">Mid / End / Subject</td></tr>`;
        })()}
        </tbody>
      </table>
      ${!subjects.length && dynamic ? `<div class="empty-note" style="margin-bottom:12px;">No marks recorded for this pupil yet.</div>`:''}
      ${c.bestSixMode? `<div class="rc-best6">Result calculated from this pupil's <b>best six subjects</b> (incl. SP1 &amp; SP2, each out of ${c.maxScore}) &mdash; total possible <b>${c.marksPossible}</b> marks.</div>`:''}
      ${reportSummaryHtml(c, totalLabel, pos)}
      ${reportCommentsHtml(student)}
      ${reportSignatureHtml()}
      ${SETTINGS.reportFooter? `<div style="text-align:center;font-size:10px;color:#6B5C56;margin-top:10px;">${examEsc(SETTINGS.reportFooter)}</div>`:''}
    </div>`;
}

function reportPeriodLabel(period){ return period==='cat1' ? 'Mid' : period==='cat2' ? 'End' : 'Mid & End'; }
function studentForReportPeriod(student, ck, period){
  if(!['cat1','cat2'].includes(period)) return student;
  const scores = {...(student.scores || {})};
  subjectsForStudent(student, ck).forEach(su=>{
    const source = (student.scores && student.scores[su]) || {};
    const value = source[period];
    scores[su] = {...source, cat1:value, cat2:value};
  });
  return {...student, scores};
}
function examPairScoreValue(scoreBook, student, subject){
  const value = scoreValueFromBook(scoreBook, pupilScoreId(student), subject);
  return value === '' || value === null || value === undefined || isNaN(Number(value)) ? null : Number(value);
}
function examPairReportContext(student, ck, pair){
  const subjects = subjectsForStudent(student, ck);
  const scoreId = pupilScoreId(student);
  const averagedBook = {};
  subjects.forEach(subject=>{
    const mid = examPairScoreValue(pair.midScoreBook, student, subject);
    const end = examPairScoreValue(pair.endScoreBook, student, subject);
    const percentages = [];
    if(mid !== null) percentages.push(mid / maxScoreForExam(pair.midExam) * 100);
    if(end !== null) percentages.push(end / maxScoreForExam(pair.endExam) * 100);
    if(percentages.length) setScoreValueInBook(averagedBook, scoreId, subject, Calc.round1(percentages.reduce((a,b)=>a+b,0) / percentages.length));
  });
  const combinedExam = {...pair.midExam, name:String(pair.midExam.name || 'Mid-Term')+' + '+String(pair.endExam.name || 'End of Term'), type:'Mid and End', maxScore:100};
  return {exam:combinedExam, scoreBook:averagedBook, c:computeExamStudent(student, subjects, ck, combinedExam, averagedBook), subjects};
}
function computeReportStudent(student, ck, exam, scoreBook, scorePeriod, reportExamPair){
  if(exam && reportExamPair){
    if(scorePeriod==='cat1') return computeExamStudent(student, subjectsForStudent(student, ck), ck, reportExamPair.midExam, reportExamPair.midScoreBook);
    if(scorePeriod==='cat2') return computeExamStudent(student, subjectsForStudent(student, ck), ck, reportExamPair.endExam, reportExamPair.endScoreBook);
    return examPairReportContext(student, ck, reportExamPair).c;
  }
  if(exam) return computeExamStudent(student, subjectsForStudent(student, ck), ck, exam, scoreBook);
  return computeStudent(studentForReportPeriod(student, ck, scorePeriod), subjectsForStudent(student, ck), ck);
}
function examPairReportCardHtml(ck, student, posInfo, termId, pair){
  const context = examPairReportContext(student, ck, pair);
  const base = examReportCardHtml(ck, student, posInfo, context.exam, context.scoreBook, termId);
  const container = document.createElement('div');
  container.innerHTML = base;
  const table = container.querySelector('.rc-table');
  table.innerHTML = '';
  const thead = table.createTHead();
  const header = thead.insertRow();
  const headers = ['Subject','Mid (of '+maxScoreForExam(pair.midExam)+')','End (of '+maxScoreForExam(pair.endExam)+')','Average %','Grade','Remark'];
  headers.forEach((label,index)=>{
    const cell = document.createElement('th');
    cell.textContent = label;
    if(index===0 || index===5) cell.className = 'left';
    header.appendChild(cell);
  });
  const tbody = table.createTBody();
  const group = context.c.group;
  context.subjects.forEach((subject,index)=>{
    const row = tbody.insertRow();
    const mid = examPairScoreValue(pair.midScoreBook, student, subject);
    const end = examPairScoreValue(pair.endScoreBook, student, subject);
    const pct = context.c.subjPct[index];
    const values = [subjName(subject), mid===null?'—':mid, end===null?'—':end, pct===null?'—':pct+'%', Calc.grade(pct, group).l, Calc.remark(pct, group) || '—'];
    values.forEach((value,column)=>{
      const cell = row.insertCell();
      cell.textContent = String(value);
      if(column===0 || column===5) cell.className = 'left';
    });
  });
  const summary = tbody.insertRow();
  summary.style.fontWeight = '700';
  summary.style.background = '#F6EFE1';
  const summaryLabel = summary.insertCell();
  summaryLabel.colSpan = 2;
  summaryLabel.className = 'left';
  summaryLabel.textContent = 'Average Percent Total';
  const obtained = summary.insertCell();
  obtained.textContent = context.c.marksObtained===null?'—':String(context.c.marksObtained);
  const totalLabel = summary.insertCell();
  totalLabel.className = 'left';
  totalLabel.textContent = 'Total Percent Points';
  const possible = summary.insertCell();
  possible.textContent = context.c.marksPossible===null?'—':String(context.c.marksPossible);
  const overall = summary.insertCell();
  overall.className = 'left';
  overall.textContent = context.c.overall===null?'—':context.c.overall+'%';
  return container.innerHTML;
}
function reportCardHtml(ck, student, posInfo, exam, scoreBook, termId, scorePeriod, reportExamPair){
  scorePeriod = ['cat1','cat2'].includes(scorePeriod) ? scorePeriod : 'both';
  if(exam && reportExamPair){
    if(scorePeriod==='both') return examPairReportCardHtml(ck, student, posInfo, termId, reportExamPair);
    const selectedExam = scorePeriod==='cat1' ? reportExamPair.midExam : reportExamPair.endExam;
    const selectedBook = scorePeriod==='cat1' ? reportExamPair.midScoreBook : reportExamPair.endScoreBook;
    return examReportCardHtml(ck, student, posInfo, selectedExam, selectedBook, termId);
  }
  if(exam || scorePeriod==='both') return reportCardHtmlBoth(ck, student, posInfo, exam, scoreBook, termId);
  const cardStudent = studentForReportPeriod(student, ck, scorePeriod);
  const container = document.createElement('div');
  container.innerHTML = reportCardHtmlBoth(ck, cardStudent, posInfo, null, scoreBook, termId);
  const allSubjects = subjectsForStudent(cardStudent, ck);
  const dynamic = DYNAMIC_REPORT_CLASSES.has(ck);
  const subjects = dynamic ? allSubjects.filter(su=>typeof ((cardStudent.scores && cardStudent.scores[su]) || {})[scorePeriod] === 'number') : allSubjects;
  const useSubjects = subjects.length ? subjects : allSubjects;
  const c = computeStudent(cardStudent, useSubjects, ck);
  const group = Calc.groupFor(ck);
  const table = container.querySelector('.rc-table');
  const rows = useSubjects.map((su,si)=>{
    const sc=(cardStudent.scores&&cardStudent.scores[su])||{};
    const pct=c.subjPct[si], g=Calc.grade(pct, group);
    return `<tr><td class="left">${examEsc(subjName(su))}</td><td>${sc[scorePeriod]??'-'}</td><td>${g.l}</td><td class="left">${examEsc(Calc.remark(pct, group))}</td></tr>`;
  }).join('');
  const values=useSubjects.map(su=>(cardStudent.scores&&cardStudent.scores[su]||{})[scorePeriod]).filter(value=>typeof value==='number');
  const average=values.length?Calc.round1(values.reduce((a,b)=>a+b,0)/values.length):'-';
  table.innerHTML = `<thead><tr><th class="left">Subject</th><th>${reportPeriodLabel(scorePeriod)}</th><th>Grade</th><th class="left">Remark</th></tr></thead>
    <tbody>${rows}
      <tr style="font-weight:700;background:#F6EFE1;"><td class="left">Marks Obtained</td><td>${c.marksObtained!==null?c.marksObtained:'-'}</td><td class="left">Total Marks</td><td>${c.marksPossible||'-'}</td></tr>
      <tr style="font-style:italic;background:#F6EFE1;"><td class="left">Average ${reportPeriodLabel(scorePeriod)}</td><td>${average}</td><td class="left">Overall</td><td>${c.overall!==null?c.overall+'%':'-'}</td></tr>
    </tbody>`;
  const subtitle = container.querySelector('.rc-head .sub2');
  if(subtitle) subtitle.textContent = `${currentTermName()} — ${reportPeriodLabel(scorePeriod)} Pupil Report Card`;
  return container.innerHTML;
}

function examReportCardHtml(ck, student, posInfo, exam, scoreBook, termId){
  const useSubjects = subjectsForStudent(student, ck);
  const c = computeExamStudent(student, useSubjects, ck, exam, scoreBook);
  const logo = SETTINGS.logoDataUrl ? `<img class="crest-logo" src="${SETTINGS.logoDataUrl}">` : `<div class="crest2">${(SETTINGS.schoolName||'HS').split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase()}</div>`;
  const contactBits = [SETTINGS.address, SETTINGS.phone, SETTINGS.email].filter(Boolean);
  const pos = posInfo || {};
  return `
    <div class="rc-sheet">
      <div class="rc-head">
        ${logo}
        <h2>${examEsc(SETTINGS.schoolName)}</h2>
        <div class="sub1">${examEsc(SETTINGS.motto)}</div>
        ${contactBits.length? `<div class="sub1">${contactBits.map(examEsc).join(' &middot; ')}</div>` : ''}
        ${SETTINGS.reportHeader? `<div class="sub1">${examEsc(SETTINGS.reportHeader)}</div>`:''}
        <div class="sub2">${examEsc(termDisplayName(termId))} &mdash; ${examEsc(examReportTitle(exam))}</div>
      </div>
      <div class="rc-meta">
        <div><b>Name:</b> ${examEsc(student.name)}</div><div><b>Class:</b> ${examEsc(classLabel(ck))}</div>
        <div><b>Admission No.:</b> ${examEsc(student.admNo||'-')}</div><div><b>Section:</b> ${examEsc(student.section||'-')}</div>
        <div><b>Exam:</b> ${examEsc(exam.name)}</div><div><b>Exam Type:</b> ${examEsc(exam.type || '-')}</div>
      </div>
      <table class="rc-table">
        <thead><tr><th class="left">Subject</th><th>Score</th><th>Max Score</th><th>Percentage</th><th>Grade</th><th class="left">Remark</th></tr></thead>
        <tbody>${useSubjects.map((su,si)=>{
          const raw = c.subjRaw[si];
          const pct = c.subjPct[si];
          const g = Calc.grade(pct, c.group);
          return `<tr><td class="left">${examEsc(subjName(su))}</td><td>${raw!==null?raw:'-'}</td><td>${c.maxScore}</td><td>${pct!==null?pct+'%':'-'}</td><td>${g.l}</td><td class="left">${examEsc(Calc.remark(pct, c.group))}</td></tr>`;
        }).join('')}
        <tr style="font-weight:700;background:#F6EFE1;"><td class="left" colspan="2">Marks Obtained</td><td>${c.marksObtained!==null?c.marksObtained:'-'}</td><td class="left">Total Marks</td><td>${c.marksPossible||'-'}</td><td class="left">${c.overall!==null?c.overall+'%':'-'}</td></tr>
        </tbody>
      </table>
      ${c.bestSixMode? `<div class="rc-best6">Result calculated from this pupil's <b>best six subjects</b> for this examination, each out of ${c.maxScore}.</div>`:''}
      ${reportSummaryHtml(c, c.bestSixMode ? 'Total Marks (Best 6)' : 'Total %', pos)}
      ${reportCommentsHtml(student)}
      ${reportSignatureHtml()}
      ${SETTINGS.reportFooter? `<div style="text-align:center;font-size:10px;color:#6B5C56;margin-top:10px;">${examEsc(SETTINGS.reportFooter)}</div>`:''}
    </div>`;
}

function reportSummaryHtml(c, totalLabel, pos){
  return `<div class="rc-summary" style="grid-template-columns:repeat(5,1fr);">
    <div class="box"><div class="l">${examEsc(totalLabel)}</div><div class="v" style="font-size:${c.bestSixMode?'14px':'16px'};">${c.total!==null?c.total:'-'}</div></div>
    <div class="box"><div class="l">Marks Obtained</div><div class="v" style="font-size:16px;">${c.marksObtained!==null? c.marksObtained : '-'}</div></div>
    <div class="box"><div class="l">Total Marks</div><div class="v" style="font-size:16px;">${c.marksPossible||'-'}</div></div>
    <div class="box"><div class="l">Overall %</div><div class="v">${c.overall!==null?c.overall+'%':'-'}</div></div>
    <div class="box"><div class="l">Grade</div><div class="v">${c.grade.l}</div></div>
  </div>
  <div class="rc-summary" style="grid-template-columns:repeat(1,1fr);margin-top:8px;">
    <div class="box"><div class="l">Total Class Average</div><div class="v">${pos.classAverage!=null?pos.classAverage+'%':'-'}</div></div>
  </div>`;
}
function reportCommentsHtml(student){
  return `<div class="rc-comments">
    <div><span class="c-label">Attendance:</span> ${examEsc(student.attendance||'-')} &nbsp; <span class="c-label">Conduct:</span> ${examEsc(student.conduct||'-')} &nbsp; <span class="c-label">Homework:</span> ${examEsc(student.homework||'-')} &nbsp; <span class="c-label">Behaviour:</span> ${examEsc(student.behaviour||'-')}</div>
    <div><span class="c-label">Teacher's comment:</span> ${student.teacherComment? '"' + examEsc(student.teacherComment) + '"' : '-'}</div>
    <div><span class="c-label">Head teacher's comment:</span> ${student.headComment? '"' + examEsc(student.headComment) + '"' : '-'}</div>
  </div>`;
}
function reportSignatureHtml(){
  return `<div class="rc-sign" style="margin-top:34px;">
    <div class="line" style="padding-top:26px;">${examEsc(SETTINGS.headTeacherName || 'Class Teacher')}</div>
    <div class="line" style="padding-top:26px;">${examEsc(SETTINGS.principalName || 'Head Teacher')}</div>
    ${SETTINGS.signatureImg? `<img src="${SETTINGS.signatureImg}" style="height:28px;">`:''}
    ${SETTINGS.stampImg? `<img src="${SETTINGS.stampImg}" style="height:40px;">`:''}
  </div>`;
}

function applyReportCardPrintOrientation(){
  if(!document.querySelector('.rc-print-area .rc-sheet')) return;
  const orientation = document.body.classList.contains('report-card-landscape') ? 'landscape' : 'portrait';
  let style = document.getElementById('reportCardPrintPageSize');
  if(!style){
    style = document.createElement('style');
    style.id = 'reportCardPrintPageSize';
    document.head.appendChild(style);
  }
  style.textContent = `@media print{@page{size:A4 ${orientation};margin:5mm;}@page smsReportPortrait{size:A4 portrait;margin:5mm;}@page smsReportLandscape{size:A4 landscape;margin:5mm;}}`;
}
window.addEventListener('beforeprint', applyReportCardPrintOrientation);
window.addEventListener('afterprint', ()=>document.getElementById('reportCardPrintPageSize')?.remove());

function showReportPreview(ck, idxArr, exam, scoreBook, termId, scorePeriod, reportExamPair){
  scorePeriod = ['cat1','cat2'].includes(scorePeriod) ? scorePeriod : 'both';
  const students = App.data[termId || App.currentTermId][ck];
  const allComputed = students.map((s,i)=>({i, c:computeReportStudent(s, ck, exam, scoreBook, scorePeriod, reportExamPair)}));
  const classScores = allComputed.map(x=>x.c.overall).filter(v=>typeof v==='number');
  const classAverage = classScores.length ? Calc.round1(classScores.reduce((a,b)=>a+b,0)/classScores.length) : null;
  const area = document.getElementById('rcPreviewArea');
  const html = idxArr.map(i=> reportCardHtml(ck, students[i], { classAverage }, exam, scoreBook, termId || App.currentTermId, scorePeriod, reportExamPair)).join('');
  area.innerHTML = `<div class="rc-toolbar">
      <button class="btn sm" id="rcPrintBtn">Print${idxArr.length>1?' all ('+idxArr.length+')':''}</button>
      <button class="btn line sm" id="rcExportExcelBtn">Export Excel</button>
      <button class="btn line sm" id="rcExportPdfBtn">Export PDF</button>
      <button class="btn line sm" id="rcCloseBtn">Close preview</button></div>
    <div class="rc-print-area">${html}</div>`;
  if(area.scrollIntoView) area.scrollIntoView({behavior:'smooth'});
  document.getElementById('rcPrintBtn').onclick = ()=>{ applyReportCardPrintOrientation(); window.print(); };
  document.getElementById('rcCloseBtn').onclick = ()=> area.innerHTML='';
  document.getElementById('rcExportExcelBtn').onclick = ()=>{
    const headers = ['Name','Admission No.','Report','Total','Marks Obtained','Total Marks','Overall %','Grade','Total Class Average'];
    const rows = idxArr.map(i=>{ const s=students[i]; const c=computeReportStudent(s, ck, exam, scoreBook, scorePeriod, reportExamPair);
      return [s.name, s.admNo||'', exam ? (reportExamPair && scorePeriod==='both' ? 'Mid and End' : exam.name) : reportPeriodLabel(scorePeriod)+' Term Report', c.total??'', c.marksObtained??'', c.marksPossible??'', c.overall!==null?c.overall+'%':'', c.grade.l, classAverage!=null?classAverage+'%':'']; });
    Export.toExcel(headers, rows, `${exam ? safeKey(exam.name) : 'Report_Cards'}_${CLASS_LABEL[ck].replace(/&mdash;| /g,'_')}`, 'Report Cards');
  };
  document.getElementById('rcExportPdfBtn').onclick = ()=>{ applyReportCardPrintOrientation(); window.print(); };
}
