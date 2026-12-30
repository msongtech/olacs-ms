function attendanceScoreCorrelation(rows){
  const pairs = rows.filter(r=>typeof r.attRate === 'number' && typeof r.score === 'number');
  if(pairs.length < 2) return null;
  const avgX = pairs.reduce((a,r)=>a+r.attRate,0) / pairs.length;
  const avgY = pairs.reduce((a,r)=>a+r.score,0) / pairs.length;
  const num = pairs.reduce((a,r)=>a+((r.attRate-avgX)*(r.score-avgY)),0);
  const denX = Math.sqrt(pairs.reduce((a,r)=>a+Math.pow(r.attRate-avgX,2),0));
  const denY = Math.sqrt(pairs.reduce((a,r)=>a+Math.pow(r.score-avgY,2),0));
  return denX && denY ? Calc.round1(num/(denX*denY)) : null;
}

function attendanceScoreStatus(attRate, score){
  if(typeof attRate !== 'number' && typeof score !== 'number') return {label:'No data', cls:'dash'};
  if(typeof attRate === 'number' && attRate < 85 && typeof score === 'number' && score < Calc.passMarkFor(App.currentClass)) return {label:'Priority support', cls:'D'};
  if(typeof attRate === 'number' && attRate < 85) return {label:'Attendance concern', cls:'Bplus'};
  if(typeof score === 'number' && score < Calc.passMarkFor(App.currentClass)) return {label:'Academic concern', cls:'C'};
  if(typeof attRate === 'number' && attRate >= 90 && typeof score === 'number' && score >= 70) return {label:'On track', cls:'A'};
  return {label:'Monitor', cls:'B'};
}

function attendanceChart(canvasId, config){
  const canvas=document.getElementById(canvasId);
  if(!window.Chart || !canvas) return null;
  const chart=new Chart(canvas,config);
  App.attCharts=App.attCharts||[];
  App.attCharts.push(chart);
  return chart;
}

async function renderAttendance(){
  const main = document.getElementById('mainArea');
  if(App.attCharts) App.attCharts.forEach(chart=>{ try{chart.destroy();}catch(e){} });
  App.attCharts = [];
  if(!App.session || !roleAllows('attendance')){
    main.innerHTML = `<div class="empty-note">You do not have permission to access Attendance.</div>`;
    return;
  }
  const allTerms = App.terms || [];
  const appTerm = allTerms.find(t=>t.id===App.currentTermId) || allTerms[0] || {};
  const allYears = (SETTINGS.academicYears || []).filter(y=>y && y.id);
  const defaultYearId = termAcademicYearId(appTerm) || (allYears[0] && allYears[0].id) || '';
  if(!App.attAcademicYearFilter || !allYears.some(y=>y.id===App.attAcademicYearFilter)) App.attAcademicYearFilter = defaultYearId;
  let yearTerms = allTerms.filter(t=>termAcademicYearId(t)===App.attAcademicYearFilter);
  if(!yearTerms.length) yearTerms = allTerms.slice();
  if(!yearTerms.some(t=>t.id===App.attTermFilter)) App.attTermFilter = (yearTerms.find(t=>t.id===App.currentTermId) || yearTerms[0] || appTerm).id;
  const termId = App.attTermFilter || App.currentTermId;
  const activeTerm = allTerms.find(t=>t.id===termId) || appTerm;
  if(MOCK_ORDER.includes(App.currentClass)) App.currentClass = 'GRADE 1';
  const ck = App.currentClass;
  const students = await loadClassData(termId, ck);
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const attKey = `attendance:${termId}:${ck}`;
  const records = await DB.get(attKey, {});
  const dates = Object.keys(records).sort().reverse();
  const activeDate = App.attDate && dates.includes(App.attDate) ? App.attDate : today;
  const dayRecord = records[activeDate] || {};
  App.attRange = App.attRange || 'term'; // week | month | term | custom
  if(!Array.isArray(App.attSelectedPupils)){
    const oldSelection = App.attStudentFilter !== undefined && App.attStudentFilter !== '' ? Number(App.attStudentFilter) : null;
    App.attSelectedPupils = oldSelection !== null && Number.isInteger(oldSelection) && students[oldSelection] ? [oldSelection] : students.map((_,i)=>i);
  }
  App.attSelectedPupils = [...new Set(App.attSelectedPupils.map(Number).filter(i=>Number.isInteger(i) && i>=0 && i<students.length))];
  const selectedPupils = new Set(App.attSelectedPupils);
  const sections = [...new Set(students.map(s=>String(s.section||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  if(!sections.includes(App.attSectionFilter)) App.attSectionFilter = 'all';
  App.attStatusFilter = App.attStatusFilter || 'all';
  App.attPupilSearch = App.attPupilSearch || '';
  App.attFrom = App.attFrom || '';
  App.attTo = App.attTo || today;
  const regMetaKey = 'attendanceRegisterMeta';
  const regMeta = await DB.get(regMetaKey, {});

  function inRange(dateStr){
    if(App.attRange==='term') return true;
    if(App.attRange==='custom'){
      if(!App.attFrom && !App.attTo) return true;
      if(App.attFrom && dateStr < App.attFrom) return false;
      if(App.attTo && dateStr > App.attTo) return false;
      return true;
    }
    const d = new Date(dateStr+'T00:00:00'), localNow = new Date();
    const age = localNow.getTime()-d.getTime();
    if(age < 0) return false;
    if(App.attRange==='week'){ const wk = 7*24*3600*1000; return age <= wk; }
    if(App.attRange==='month'){ const mo = 31*24*3600*1000; return age <= mo; }
    return true;
  }
  const rangedDates = [...dates].filter(inRange).sort();
  const statusAt=(dateStr,i)=>{
    const rec=records[dateStr];
    if(!rec || !Object.prototype.hasOwnProperty.call(rec,i)) return null;
    return ['present','absent','late'].includes(rec[i]) ? rec[i] : null;
  };
  const statusMatches = value=>{
    if(App.attStatusFilter==='unmarked') return value===null;
    if(App.attStatusFilter==='all') return value!==null;
    return value===App.attStatusFilter;
  };
  const reportPupilIndices = students.map((_,i)=>i).filter(i=>selectedPupils.has(i) && (App.attSectionFilter==='all' || String(students[i].section||'').trim()===App.attSectionFilter));
  const pupilSelectionRows = students.map((s,i)=>({s,i})).filter(({s})=>App.attSectionFilter==='all'||String(s.section||'').trim()===App.attSectionFilter);
  const attendanceScoreRows = reportPupilIndices.map(i=>{
    const s = students[i];
    const rawMarks = rangedDates.map(d=>statusAt(d,i));
    const marks = rawMarks.filter(statusMatches);
    const marked = marks.filter(v=>v!==null);
    const present = marks.filter(v=>v==='present'||v==='late').length;
    const absent = marks.filter(v=>v==='absent').length;
    const late = marks.filter(v=>v==='late').length;
    const missing = marks.filter(v=>v===null).length;
    const attRate = marked.length ? Calc.round1(present/marked.length*100) : null;
    const score = computeStudent(s, subjectsForStudent(s, ck), ck).overall;
    const status = attendanceScoreStatus(attRate, score);
    return { s, i, days:App.attStatusFilter==='unmarked'?missing:marked.length, present, absent, late, attRate, score, status };
  }).filter(r=>App.attStatusFilter==='all' || r.days>0);
  const attendanceScorePairs = attendanceScoreRows.filter(r=>typeof r.attRate === 'number' && typeof r.score === 'number');
  const attendanceScoreCorr = App.attStatusFilter==='all' ? attendanceScoreCorrelation(attendanceScoreRows) : null;
  const periodCounts = {present:0,late:0,absent:0,unmarked:0};
  rangedDates.forEach(d=>reportPupilIndices.forEach(i=>{
    const value=statusAt(d,i);
    if(value===null && App.attStatusFilter==='all'){ periodCounts.unmarked++; return; }
    if(!statusMatches(value)) return;
    if(value===null) periodCounts.unmarked++;
    else if(value==='present') periodCounts.present++;
    else if(value==='late') periodCounts.late++;
    else if(value==='absent') periodCounts.absent++;
  }));
  const attendancePriorityRows = attendanceScoreRows
    .filter(r=>r.status.label === 'Priority support' || r.status.label === 'Attendance concern' || r.status.label === 'Academic concern')
    .sort((a,b)=>(a.attRate??101)-(b.attRate??101) || (a.score??101)-(b.score??101));

  const isToday = activeDate === today;
  App.attHistorySearch = App.attHistorySearch || '';
  App.attHistoryFrom = App.attHistoryFrom || '';
  App.attHistoryTo = App.attHistoryTo || '';
  App.attHistoryStatus = App.attHistoryStatus || 'all';
  if(!sections.includes(App.attHistorySection)) App.attHistorySection = 'all';
  const historyScopeIndices = students.map((s,i)=>({s,i})).filter(({s})=>App.attHistorySection==='all'||String(s.section||'').trim()===App.attHistorySection).map(({i})=>i);
  const historyScopeName = App.attHistorySection==='all' ? 'All sections' : `Section ${App.attHistorySection}`;
  if(!Array.isArray(App.attSelectedRegisters)) App.attSelectedRegisters = [];
  const historySearchMatches = (d,q)=>{
    if(!q) return true;
    const meta=regMeta[`${termId}::${ck}::${d}`]||{};
    return `${d} ${meta.createdBy||''}`.toLowerCase().includes(q);
  };
  const historyBaseDates = dates.filter(d=>{
    if(App.attHistoryFrom && d<App.attHistoryFrom) return false;
    if(App.attHistoryTo && d>App.attHistoryTo) return false;
    const marks=records[d]||{};
    if(App.attHistoryStatus==='unmarked' && !historyScopeIndices.some(i=>!Object.prototype.hasOwnProperty.call(marks,i))) return false;
    if(['present','absent','late'].includes(App.attHistoryStatus) && !historyScopeIndices.some(i=>marks[i]===App.attHistoryStatus)) return false;
    return true;
  });
  const historyDates = historyBaseDates.filter(d=>historySearchMatches(d,String(App.attHistorySearch||'').trim().toLowerCase()));
  const selectedHistoryDates = App.attSelectedRegisters.filter(d=>historyBaseDates.includes(d) && historySearchMatches(d,String(App.attHistorySearch||'').trim().toLowerCase()));
  const getSelectedHistoryDates = ()=>{
    const input=document.getElementById('attHistorySearch');
    const q=String(input ? input.value : App.attHistorySearch).trim().toLowerCase();
    return App.attSelectedRegisters.filter(d=>historyBaseDates.includes(d) && historySearchMatches(d,q));
  };
  const yearOptions = allYears.map(y=>`<option value="${escAttr(y.id)}" ${y.id===App.attAcademicYearFilter?'selected':''}>${escAttr(y.name||y.id)}</option>`).join('');
  const termOptions = yearTerms.map(t=>`<option value="${escAttr(t.id)}" ${t.id===termId?'selected':''}>${escAttr(t.name||t.id)}</option>`).join('');

  main.innerHTML = `
    <div class="class-strip">${groupChips(ck, {hideExam:true})}</div>
    <div class="page-head"><div><h1>Attendance</h1><div class="meta">${CLASS_LABEL[ck].replace(/&mdash;/g,'-')} &middot; ${students.length} pupils &middot; ${escAttr(activeTerm.name||'')}</div></div>
      <div class="head-actions">
        <label class="att-period-filter">Academic year <select id="attAcademicYear">${yearOptions}</select></label>
        <label class="att-period-filter">Term <select id="attTerm">${termOptions}</select></label>
        <input type="date" id="attDate" value="${activeDate}" max="${today}" style="padding:7px 10px;border-radius:8px;border:1px solid var(--line);">
        ${isToday ? `<button class="btn sm" id="attSaveBtn">Save register</button>` : ''}
      </div></div>
    ${!isToday ? `<div class="empty-note">&#128274;&nbsp; Viewing the saved register for <b>${activeDate}</b> &mdash; read-only. Attendance can only be marked or changed for today (${today}); past and future dates are for review only.</div>` : ''}
    <div class="panel" id="attHistory">
      <h2>Saved Registers</h2>
      <div class="panel-sub">Daily registers saved for ${CLASS_LABEL[ck].replace(/&mdash;/g,'-')}; section and status filters scope the history details and exports.</div>
      <div class="att-history-tools">
        <input type="search" id="attHistorySearch" value="${escAttr(App.attHistorySearch)}" placeholder="Search date or creator">
        <button class="btn line sm" id="attHistorySearchBtn">Search</button>
        <label>From <input type="date" id="attHistoryFrom" value="${App.attHistoryFrom}"></label>
        <label>To <input type="date" id="attHistoryTo" value="${App.attHistoryTo}"></label>
        <label>Section <select id="attHistorySection"><option value="all" ${App.attHistorySection==='all'?'selected':''}>All sections</option>${sections.map(s=>`<option value="${escAttr(s)}" ${App.attHistorySection===s?'selected':''}>${escAttr(s)}</option>`).join('')}</select></label>
        <label>Status <select id="attHistoryStatus"><option value="all" ${App.attHistoryStatus==='all'?'selected':''}>All registers</option><option value="present" ${App.attHistoryStatus==='present'?'selected':''}>Present</option><option value="absent" ${App.attHistoryStatus==='absent'?'selected':''}>Absent</option><option value="late" ${App.attHistoryStatus==='late'?'selected':''}>Late</option><option value="unmarked" ${App.attHistoryStatus==='unmarked'?'selected':''}>Incomplete</option></select></label>
        <button class="btn line sm" id="attHistorySelectAll">Select all shown</button>
        <button class="btn line sm" id="attHistoryClear">Clear selection</button>
        <button class="btn line sm" id="attHistoryPrint" ${selectedHistoryDates.length?'':'disabled'}>Print selected</button>
        <button class="btn line sm" id="attHistoryPdf" ${selectedHistoryDates.length?'':'disabled'}>PDF selected</button>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th class="sn-th">SN</th><th>Select</th><th class="left">Register Name</th><th>Date Created</th><th>Last Updated</th><th>Updated By</th><th>Grade/Class</th><th>Register Period</th><th>Status</th><th>Created By</th><th></th></tr></thead>
        <tbody>${historyDates.length? historyDates.map((d)=>{ const meta = regMeta[`${termId}::${ck}::${d}`] || {};
          const marks=records[d]||{};
          const marked=historyScopeIndices.filter(i=>['present','absent','late'].includes(marks[i])).length;
          const registerStatus=marked>=historyScopeIndices.length && historyScopeIndices.length ? 'Complete' : `Incomplete · ${marked}/${historyScopeIndices.length}`;
          return `<tr data-history-search="${escAttr(`${d} ${meta.createdBy||''}`.toLowerCase())}" ${d===activeDate?'style="background:#FFF6E5;"':''}><td class="sn-cell">${dates.indexOf(d)+1}</td>
          <td><input type="checkbox" data-history-date="${d}" ${selectedHistoryDates.includes(d)?'checked':''} aria-label="Select register for ${d}"></td>
          <td class="left">${CLASS_LABEL[ck].replace(/&mdash;/g,'-')} &mdash; ${fmtDate(d)}</td>
          <td class="num">${meta.createdAt? fmtDateTime(meta.createdAt) : fmtDate(d)}</td>
          <td class="num">${meta.updatedAt? fmtDateTime(meta.updatedAt) : '—'}</td>
          <td class="num">${meta.updatedBy || '—'}</td>
          <td class="num">${CLASS_LABEL[ck].replace(/&mdash;/g,'-')} · ${escAttr(historyScopeName)}</td>
          <td class="num">Daily</td>
          <td>${registerStatus}</td>
          <td class="num">${meta.createdBy || '—'}</td>
          <td><button class="edit-col-btn" data-openregister="${d}">${d===activeDate?'Viewing':'Open'}</button></td></tr>`;
        }).join('') : `<tr><td colspan="11" style="text-align:center;padding:16px;color:var(--ink-soft);">${dates.length?'No registers match these filters.':'No registers saved yet for this class.'}</td></tr>`}</tbody>
      </table></div>
    </div>
    <div class="panel">
      <h2>Attendance analytics</h2>
      <div class="panel-sub">Choose the reporting period, section, pupils, and status. Only saved marks are treated as present, absent, or late; missing marks remain unmarked.</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
        <label class="att-period-filter">Section <select id="attSectionFilter"><option value="all">All sections</option>${sections.map(s=>`<option value="${escAttr(s)}" ${App.attSectionFilter===s?'selected':''}>${escAttr(s)}</option>`).join('')}</select></label>
        <label class="att-period-filter">Status <select id="attStatusFilter">
          <option value="all" ${App.attStatusFilter==='all'?'selected':''}>All recorded statuses</option>
          <option value="present" ${App.attStatusFilter==='present'?'selected':''}>Present only</option>
          <option value="absent" ${App.attStatusFilter==='absent'?'selected':''}>Absent only</option>
          <option value="late" ${App.attStatusFilter==='late'?'selected':''}>Late only</option>
          <option value="unmarked" ${App.attStatusFilter==='unmarked'?'selected':''}>Unmarked only</option>
        </select></label>
        <div style="display:flex;gap:4px;">
          <button class="btn ${App.attRange==='week'?'gold':'line'} sm" data-range="week">Week</button>
          <button class="btn ${App.attRange==='month'?'gold':'line'} sm" data-range="month">Month</button>
          <button class="btn ${App.attRange==='term'?'gold':'line'} sm" data-range="term">Term</button>
          <button class="btn ${App.attRange==='custom'?'gold':'line'} sm" data-range="custom">Custom Date Range</button>
        </div>
        ${App.attRange==='custom'? `<div style="display:flex;gap:8px;align-items:center;">
          <label style="font-size:11.5px;color:var(--ink-soft);">From <input type="date" id="attFrom" value="${App.attFrom}" max="${today}" style="padding:5px 8px;border-radius:7px;border:1px solid var(--line);"></label>
          <label style="font-size:11.5px;color:var(--ink-soft);">To <input type="date" id="attTo" value="${App.attTo}" max="${today}" style="padding:5px 8px;border-radius:7px;border:1px solid var(--line);"></label>
        </div>` : ''}
        <div style="margin-left:auto;display:flex;gap:8px;">
          <button class="btn line sm" id="clearAttFilters">Clear filters</button>
          <button class="btn line sm" id="printAttBtn">Preview / Print selected</button>
          <button class="btn line sm" id="exportAttExcelBtn">Export Excel</button>
          <button class="btn line sm" id="exportAttPdfBtn">Export PDF</button>
        </div>
      </div>
      <div class="att-pupil-selection">
        <details class="att-pupil-picker" id="attPupilDropdown">
          <summary>Quick pupil picker <span>${reportPupilIndices.length} selected</span></summary>
          <div class="att-pupil-picker-body">
            <input type="search" id="attPupilDropdownSearch" value="${escAttr(App.attPupilSearch)}" placeholder="Search name or admission number">
            <div class="att-pupil-picker-options">${pupilSelectionRows.map(({s,i})=>`<label data-att-pupil-option data-search="${escAttr(`${s.name||''} ${s.admNo||''}`.toLowerCase())}"><input type="checkbox" data-att-pupil-picker="${i}" ${selectedPupils.has(i)?'checked':''}><span>${escAttr(s.name||'Pupil')} <small>${escAttr(s.admNo||'—')} · ${escAttr(s.section||'No section')}</small></span></label>`).join('')||'<div class="panel-sub">No pupils in this section.</div>'}</div>
          </div>
        </details>
        <div class="att-history-tools"><b>${reportPupilIndices.length} selected pupil(s)</b>
          <input type="search" id="attPupilSearch" value="${escAttr(App.attPupilSearch)}" placeholder="Search pupils by name or ID">
          <button class="btn line sm" id="attSelectAllPupils">Select all</button>
          <button class="btn line sm" id="attDeselectAllPupils">Deselect all</button>
          <button class="btn line sm" id="attClearPupilSelection">Clear selection</button>
        </div>
        <div class="table-wrap"><table><thead><tr><th class="sn-th">SN</th><th>Select</th><th>Admission No.</th><th class="left">Pupil</th><th>Section</th></tr></thead>
          <tbody>${pupilSelectionRows.map(({s,i})=>`<tr data-att-pupil-row data-search="${escAttr(`${s.name||''} ${s.admNo||''}`.toLowerCase())}"><td>${i+1}</td><td><input type="checkbox" data-att-pupil="${i}" ${selectedPupils.has(i)?'checked':''} aria-label="Select ${escAttr(s.name||'pupil')}"></td><td>${escAttr(s.admNo||'—')}</td><td class="left">${escAttr(s.name||'')}</td><td>${escAttr(s.section||'—')}</td></tr>`).join('') || `<tr><td colspan="5" class="empty-note">No pupils match this section.</td></tr>`}</tbody>
        </table></div>
      </div>
    </div>
    <div class="panel">
      <div class="page-head" style="margin-bottom:10px;">
        <div><h2 style="margin:0;">Pupil attendance vs scores</h2><div class="panel-sub">Compares each pupil's attendance rate in the selected period with their current overall score.</div></div>
        <div class="head-actions"><button class="btn line sm" id="exportAttScoreExcelBtn">Export analysis</button></div>
      </div>
      <div class="stat-grid">
        <div class="stat-card"><div class="label">Compared pupils</div><div class="value">${attendanceScorePairs.length}</div></div>
        <div class="stat-card"><div class="label">Attendance-score link</div><div class="value">${attendanceScoreCorr!==null? attendanceScoreCorr : '---'}</div></div>
        <div class="stat-card"><div class="label">Priority support</div><div class="value">${attendancePriorityRows.filter(r=>r.status.label==='Priority support').length}</div></div>
      </div>
      ${attendanceScorePairs.length && App.attStatusFilter==='all' ? `<div class="charts-row">
        <div class="panel" style="margin-bottom:0;"><h2>Relationship chart</h2><div class="panel-sub">Each point is one pupil. Higher attendance should generally sit further right.</div><div class="chart-box"><canvas id="chAttScore"></canvas></div></div>
        <div class="panel" style="margin-bottom:0;"><h2>Action list</h2><div class="panel-sub">Pupils needing the fastest follow-up.</div>
          <div class="table-wrap"><table>
            <thead><tr><th class="sn-th">SN</th><th class="left">Pupil</th><th>Attendance</th><th>Score</th><th class="left">Action</th></tr></thead>
            <tbody>${attendancePriorityRows.slice(0,8).map((r,idx)=>`<tr><td class="sn-cell">${idx+1}</td><td class="left">${r.s.name}</td><td class="num">${r.attRate!==null?r.attRate+'%':'---'}</td><td class="num">${r.score!==null?r.score+'%':'---'}</td><td class="left"><span class="badge grade-${r.status.cls}">${r.status.label}</span></td></tr>`).join('') || `<tr><td colspan="5" style="text-align:center;padding:14px;color:var(--ink-soft);">No urgent attendance-score concerns in this period.</td></tr>`}</tbody>
          </table></div>
        </div>
      </div>` : `<div class="empty-note">${App.attStatusFilter!=='all'?'Choose All recorded statuses to compare attendance rates with academic scores.':'Select pupils with saved attendance and scores to compare them.'}</div>`}
      <div class="table-wrap" style="margin-top:14px;"><table id="attScoreTable">
        <thead><tr><th class="sn-th">SN</th><th>Admission No.</th><th class="left">Pupil</th><th>Days Matching Filter</th><th>Present/Late</th><th>Absent</th><th>Attendance Rate</th><th>Overall Score</th><th class="left">Analysis</th></tr></thead>
        <tbody>${attendanceScoreRows.map((r,idx)=>`<tr>
          <td class="sn-cell">${idx+1}</td><td class="num">${r.s.admNo||'---'}</td><td class="left">${r.s.name}</td>
          <td class="num">${r.days}</td><td class="num">${r.present}${r.late?` (${r.late} late)`:''}</td><td class="num">${r.absent}</td>
          <td class="num">${r.attRate!==null?r.attRate+'%':'---'}</td><td class="num">${r.score!==null?r.score+'%':'---'}</td>
          <td class="left"><span class="badge grade-${r.status.cls}">${r.status.label}</span></td>
        </tr>`).join('') || `<tr><td colspan="9" style="text-align:center;padding:16px;color:var(--ink-soft);">No pupils in this class.</td></tr>`}</tbody>
      </table></div>
    </div>
    <div class="panel" id="attRegisterEntry"><h2>Mark Register</h2><div class="panel-sub">Unmarked pupils stay unmarked until a status is selected. Save updates the single daily register for this class and date.</div><div class="table-wrap"><table id="attTable">
      <thead><tr><th class="sn-th">SN</th><th>Admission No.</th><th class="left">Name</th><th>Status
        ${isToday? `<label style="float:right;font-weight:400;font-size:11.5px;display:flex;align-items:center;gap:5px;"><input type="checkbox" id="attMarkAllPresent"> Mark all Present</label>`:''}
      </th></tr></thead>
      <tbody>${students.map((s,i)=>{ const st = Object.prototype.hasOwnProperty.call(dayRecord,i) ? dayRecord[i] : ''; 
        return `<tr><td class="sn-cell">${i+1}</td><td class="num">${s.admNo||'—'}</td><td class="name-cell">${s.name}</td>
          <td><select data-i="${i}" class="attSel" ${!isToday?'disabled':''} style="padding:5px 8px;border-radius:7px;border:1px solid var(--line);${!isToday?'opacity:.6;':''}">
            <option value="" ${st===''?'selected':''}>Not marked</option>
            <option value="present" ${st==='present'?'selected':''}>Present</option>
            <option value="absent" ${st==='absent'?'selected':''}>Absent</option>
            <option value="late" ${st==='late'?'selected':''}>Late</option>
          </select></td></tr>`; }).join('') || `<tr><td colspan="4" style="text-align:center;padding:20px;color:var(--ink-soft);">No pupils in this class.</td></tr>`}</tbody>
    </table></div></div>
    <div class="stat-grid">
      <div class="stat-card"><div class="label">Present today</div><div class="value" id="attPresentCount">0</div></div>
      <div class="stat-card"><div class="label">Absent today</div><div class="value" id="attAbsentCount">0</div></div>
      <div class="stat-card"><div class="label">Today's rate</div><div class="value" id="attRate">—</div></div>
    </div>
    ${!reportPupilIndices.length ? `<div class="empty-note">Select one or more pupils to show attendance reports. No pupil records are included while the selection is empty.</div>` : rangedDates.length ? `<div class="stat-grid att-period-counts">
      <div class="stat-card"><div class="label">Present marks</div><div class="value">${periodCounts.present}</div></div>
      <div class="stat-card"><div class="label">Late marks</div><div class="value">${periodCounts.late}</div></div>
      <div class="stat-card"><div class="label">Absent marks</div><div class="value">${periodCounts.absent}</div></div>
      <div class="stat-card"><div class="label">Unmarked entries</div><div class="value">${periodCounts.unmarked}</div></div>
    </div><div class="charts-row">
      <div class="panel"><h2>${reportPupilIndices.length===1 ? `${escAttr(students[reportPupilIndices[0]].name)}'s attendance history` : 'Selected pupils attendance trend'}</h2><div class="panel-sub">Saved registers only · ${App.attRange} · selected status: ${App.attStatusFilter}</div><div class="chart-box"><canvas id="chAttTrend"></canvas></div></div>
      <div class="panel"><h2>Status breakdown</h2><div class="panel-sub">Only selected pupils and the active status filter are counted.</div><div class="chart-box"><canvas id="chAttDonut"></canvas></div></div>
    </div>` : `<div class="empty-note">No saved registers match the selected term and reporting period. Missing registers are not counted as absences.</div>`}
  `;
  wireClassChips(()=>{ App.attSelectedPupils = null; App.attSelectedRegisters=[]; renderAttendance(); });
  function recalcCounts(){
    const sels = document.querySelectorAll('.attSel');
    let present=0, absent=0, late=0, marked=0;
    sels.forEach(s=>{ if(s.value==='present'){present++;marked++;} else if(s.value==='late'){present++;late++;marked++;} else if(s.value==='absent'){absent++;marked++;} });
    document.getElementById('attPresentCount').textContent = present;
    document.getElementById('attAbsentCount').textContent = absent;
    document.getElementById('attRate').textContent = marked? Calc.round1(present/marked*100)+'%':'—';
  }
  recalcCounts();
  const rerenderAttendance = ()=>{
    const pickerOpen = !!document.getElementById('attPupilDropdown')?.open;
    renderAttendance().then(()=>{ const picker=document.getElementById('attPupilDropdown'); if(picker && pickerOpen) picker.open=true; });
  };
  document.querySelectorAll('.attSel').forEach(sel=> sel.addEventListener('change', recalcCounts));
  const markAllCb = document.getElementById('attMarkAllPresent');
  if(markAllCb) markAllCb.onchange = ()=>{
    if(markAllCb.checked) document.querySelectorAll('.attSel').forEach(sel=>{ sel.value = 'present'; });
    recalcCounts();
  };
  optionalChangeTarget('attDate').onchange = (e)=>{ App.attDate = e.target.value; renderAttendance(); };
  optionalChangeTarget('attAcademicYear').onchange = (e)=>{
    App.attAcademicYearFilter = e.target.value;
    const nextTerms = allTerms.filter(t=>termAcademicYearId(t)===App.attAcademicYearFilter);
    App.attTermFilter = (nextTerms.find(t=>t.id===App.currentTermId) || nextTerms[0] || {}).id || App.currentTermId;
    App.attSelectedPupils = null; App.attSelectedRegisters=[]; App.attDate = ''; renderAttendance();
  };
  optionalChangeTarget('attTerm').onchange = (e)=>{ App.attTermFilter=e.target.value; App.attSelectedPupils=null; App.attSelectedRegisters=[]; App.attDate=''; renderAttendance(); };
  optionalChangeTarget('attSectionFilter').onchange = (e)=>{ App.attSectionFilter=e.target.value; renderAttendance(); };
  optionalChangeTarget('attStatusFilter').onchange = (e)=>{ App.attStatusFilter=e.target.value; renderAttendance(); };
  const applyPupilSearch = value=>{
    App.attPupilSearch=value;
    const q=App.attPupilSearch.trim().toLowerCase();
    const tableSearch=document.getElementById('attPupilSearch'), dropdownSearch=document.getElementById('attPupilDropdownSearch');
    if(tableSearch && tableSearch.value!==value) tableSearch.value=value;
    if(dropdownSearch && dropdownSearch.value!==value) dropdownSearch.value=value;
    document.querySelectorAll('[data-att-pupil-row]').forEach(row=>{ row.hidden=!!q && !row.dataset.search.includes(q); });
    document.querySelectorAll('[data-att-pupil-option]').forEach(option=>{ option.hidden=!!q && !option.dataset.search.includes(q); });
  };
  document.getElementById('attPupilSearch').oninput = e=>applyPupilSearch(e.target.value);
  document.getElementById('attPupilDropdownSearch').oninput = e=>applyPupilSearch(e.target.value);
  document.getElementById('attSelectAllPupils').onclick = ()=>{
    const visible = Array.from(document.querySelectorAll('[data-att-pupil-row]:not([hidden]) [data-att-pupil]')).map(el=>Number(el.dataset.attPupil));
    App.attSelectedPupils = [...new Set([...App.attSelectedPupils,...visible])]; rerenderAttendance();
  };
  document.getElementById('attDeselectAllPupils').onclick = ()=>{
    const visible = new Set(Array.from(document.querySelectorAll('[data-att-pupil-row]:not([hidden]) [data-att-pupil]')).map(el=>Number(el.dataset.attPupil)));
    App.attSelectedPupils = App.attSelectedPupils.filter(i=>!visible.has(i)); rerenderAttendance();
  };
  document.getElementById('attClearPupilSelection').onclick = ()=>{ App.attSelectedPupils=[]; rerenderAttendance(); };
  const changePupilSelection = el=>{
    const i=Number(el.dataset.attPupil ?? el.dataset.attPupilPicker), next=new Set(App.attSelectedPupils);
    if(el.checked) next.add(i); else next.delete(i);
    App.attSelectedPupils=[...next]; rerenderAttendance();
  };
  document.querySelectorAll('[data-att-pupil],[data-att-pupil-picker]').forEach(el=>el.onchange=()=>changePupilSelection(el));
  document.getElementById('clearAttFilters').onclick = ()=>{
    App.attAcademicYearFilter=defaultYearId;
    App.attTermFilter=(allTerms.find(t=>t.id===App.currentTermId)||allTerms[0]||{}).id||App.currentTermId;
    App.attRange='term'; App.attFrom=''; App.attTo=today; App.attSectionFilter='all'; App.attStatusFilter='all'; App.attPupilSearch='';
    App.attHistorySearch=''; App.attHistoryFrom=''; App.attHistoryTo=''; App.attHistorySection='all'; App.attHistoryStatus='all';
    App.attSelectedPupils=students.map((_,i)=>i); App.attSelectedRegisters=[]; renderAttendance();
  };
  document.querySelectorAll('[data-range]').forEach(btn=> btn.addEventListener('click', ()=>{ App.attRange = btn.dataset.range; renderAttendance(); }));
  const attFromEl = document.getElementById('attFrom'), attToEl = document.getElementById('attTo');
  if(attFromEl) attFromEl.onchange = ()=>{ App.attFrom = attFromEl.value; renderAttendance(); };
  if(attToEl) attToEl.onchange = ()=>{ App.attTo = attToEl.value; renderAttendance(); };
  document.querySelectorAll('[data-openregister]').forEach(btn=> btn.addEventListener('click', ()=>{ App.attDate = btn.dataset.openregister; renderAttendance(); }));
  document.getElementById('attHistorySearch').oninput = e=>{
    App.attHistorySearch=e.target.value;
    const q=App.attHistorySearch.trim().toLowerCase();
    document.querySelectorAll('[data-history-search]').forEach(row=>{ row.hidden=!!q && !row.dataset.historySearch.includes(q); });
  };
  document.getElementById('attHistorySearchBtn').onclick = ()=>{ App.attHistorySearch=document.getElementById('attHistorySearch').value; renderAttendance(); };
  optionalChangeTarget('attHistoryFrom').onchange = e=>{ App.attHistoryFrom=e.target.value; renderAttendance(); };
  optionalChangeTarget('attHistoryTo').onchange = e=>{ App.attHistoryTo=e.target.value; renderAttendance(); };
  optionalChangeTarget('attHistorySection').onchange = e=>{ App.attHistorySection=e.target.value; renderAttendance(); };
  optionalChangeTarget('attHistoryStatus').onchange = e=>{ App.attHistoryStatus=e.target.value; renderAttendance(); };
  document.getElementById('attHistorySelectAll').onclick = ()=>{
    App.attHistorySearch=document.getElementById('attHistorySearch').value;
    const q=App.attHistorySearch.trim().toLowerCase();
    App.attSelectedRegisters=historyBaseDates.filter(d=>historySearchMatches(d,q)); renderAttendance();
  };
  document.getElementById('attHistoryClear').onclick = ()=>{ App.attSelectedRegisters=[]; renderAttendance(); };
  document.querySelectorAll('[data-history-date]').forEach(el=>el.onchange=()=>{
    const picked=new Set(App.attSelectedRegisters);
    if(el.checked) picked.add(el.dataset.historyDate); else picked.delete(el.dataset.historyDate);
    App.attSelectedRegisters=[...picked]; renderAttendance();
  });
  const historyRows = ()=>getSelectedHistoryDates().flatMap(d=>historyScopeIndices.map(i=>{
    const s=students[i];
    return [d,CLASS_LABEL[ck].replace(/&mdash;/g,'-'),s.admNo||'',s.name,
      Object.prototype.hasOwnProperty.call(records[d]||{},i) ? records[d][i] : 'Not marked'];
  }));
  document.getElementById('attHistoryPrint').onclick = ()=>{
    const chosen=getSelectedHistoryDates();
    if(!chosen.length) return;
    const rows=historyRows();
    Export.printSection(`<h1>Attendance register history</h1><div class="meta">${escAttr(activeTerm.name||'')} · ${CLASS_LABEL[ck].replace(/&mdash;/g,'-')} · ${escAttr(historyScopeName)}</div><table><thead><tr>${['Date','Class','Admission No.','Pupil','Status'].map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${escAttr(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`, 'Attendance register history');
  };
  document.getElementById('attHistoryPdf').onclick = ()=>{
    const chosen=getSelectedHistoryDates();
    if(!chosen.length) return;
    Export.toPDF(`Attendance register history - ${CLASS_LABEL[ck].replace(/&mdash;/g,'-')} - ${historyScopeName}`,['Date','Class','Admission No.','Pupil','Status'],historyRows(),`Attendance_History_${ck}_${App.attHistorySection||'all'}`);
  };
  const attSaveBtn = document.getElementById('attSaveBtn');
  if(attSaveBtn) attSaveBtn.onclick = async ()=>{
    if(!roleAllows('attendance') || !isToday){ alert('You do not have permission to edit this register.'); return; }
    const date = document.getElementById('attDate').value;
    const rec = {};
    document.querySelectorAll('.attSel').forEach(sel=>{ if(sel.value) rec[sel.dataset.i] = sel.value; });
    const previous=records[date]||{};
    if(records[date] && JSON.stringify(previous)!==JSON.stringify(rec) && !confirm('A register already exists for this date. Save these corrections to the existing register?')) return;
    const existingRegister = Object.prototype.hasOwnProperty.call(records,date);
    records[date] = rec;
    await DB.set(attKey, records);
    const notesKey=`attendanceNotes:${termId}:${ck}`;
    const notes=await DB.get(notesKey,{}), dayNotes=Object.assign({},notes[date]||{});
    students.forEach((_,i)=>{ if(rec[i]!=='absent') delete dayNotes[i]; });
    if(Object.keys(dayNotes).length) notes[date]=dayNotes; else delete notes[date];
    await DB.set(notesKey,notes);
    const markedCount=Object.keys(rec).filter(i=>['present','absent','late'].includes(rec[i])).length;
    const metaKey = `${termId}::${ck}::${date}`;
    regMeta[metaKey] = updateAttendanceRegisterMeta(regMeta[metaKey], {actorName:App.session.name,actorUid:App.session.uid,markedCount,totalCount:students.length});
    await DB.set(regMetaKey, regMeta);
    try{ await recordAttendanceNotificationEvents({termId,classKey:ck,date,students,record:rec}); }
    catch(err){ console.warn('[Attendance] Parent notification history was not updated:',err); }
    await logAction(`${existingRegister?'Updated':'Saved'} attendance for ${CLASS_LABEL[ck]} on ${date}`);
    App.attDate = date;
    renderAttendance();
  };
  const analyticsHeaders = ['Date','Admission No.','Name','Grade/Class','Section','Status'];
  const analyticsRows = ()=>rangedDates.flatMap(d=>reportPupilIndices.flatMap(i=>{
    const value=statusAt(d,i);
    if(!statusMatches(value)) return [];
    return [[d,students[i].admNo||'',students[i].name||'',CLASS_LABEL[ck].replace(/&mdash;/g,'-'),students[i].section||'',value||'Not marked']];
  }));
  document.getElementById('printAttBtn').onclick = ()=>{
    if(!reportPupilIndices.length){ alert('Select at least one pupil before previewing this report.'); return; }
    const rows=analyticsRows();
    Export.printSection(`<h1>Attendance analytics</h1><div class="meta">${escAttr(activeTerm.name||'')} · ${App.attRange} · ${CLASS_LABEL[ck].replace(/&mdash;/g,'-')}</div><table><thead><tr>${analyticsHeaders.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${escAttr(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`, 'Attendance analytics');
  };
  document.getElementById('exportAttExcelBtn').onclick = ()=>{
    if(!reportPupilIndices.length){ alert('Select at least one pupil before exporting.'); return; }
    Export.toExcel(analyticsHeaders,analyticsRows(),`Attendance_${ck}_${termId}_${App.attRange}`,'Attendance');
  };
  document.getElementById('exportAttPdfBtn').onclick = ()=>{
    if(!reportPupilIndices.length){ alert('Select at least one pupil before exporting.'); return; }
    Export.toPDF(`Attendance - ${CLASS_LABEL[ck].replace(/&mdash;/g,'-')} - ${activeTerm.name||''}`,analyticsHeaders,analyticsRows(),`Attendance_${ck}_${termId}_${App.attRange}`);
  };

  document.getElementById('exportAttScoreExcelBtn').onclick = ()=>{
    const headers = ['Admission No.','Name','Days Marked','Present/Late','Absent','Late','Attendance Rate','Overall Score','Analysis'];
    const rows = attendanceScoreRows.map(r=>[r.s.admNo||'', r.s.name, r.days, r.present, r.absent, r.late, r.attRate??'', r.score??'', r.status.label]);
    Export.toExcel(headers, rows, `Attendance_vs_Scores_${CLASS_LABEL[ck].replace(/&mdash;| /g,'_')}_${termId}`, 'Attendance Scores');
  };

  if(window.Chart && attendanceScorePairs.length && App.attStatusFilter==='all'){
    attendanceChart('chAttScore', {
      type:'scatter',
      data:{ datasets:[{ label:'Pupils', data:attendanceScorePairs.map(r=>({x:r.attRate, y:r.score, pupil:r.s.name})), backgroundColor:attendanceScorePairs.map(r=> r.status.label==='Priority support'?'#9C3B3B':r.status.label==='Attendance concern'?'#B9902E':'#4A6FA5'), pointRadius:5 }]},
      options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}, tooltip:{callbacks:{label:ctx=>`${ctx.raw.pupil}: ${ctx.raw.x}% attendance, ${ctx.raw.y}% score`}}}, scales:{x:{min:0,max:100,title:{display:true,text:'Attendance rate %'},grid:{color:'#EEE3D0'}}, y:{min:0,max:100,title:{display:true,text:'Overall score %'},grid:{color:'#EEE3D0'}}}}
    });
  }

  if(window.Chart && reportPupilIndices.length && rangedDates.length){
    const trendVals=rangedDates.map(d=>{
      const matches=reportPupilIndices.map(i=>statusAt(d,i)).filter(statusMatches);
      const marked=matches.filter(v=>v!==null);
      if(!marked.length) return null;
      return Calc.round1(marked.filter(v=>v==='present'||v==='late').length/marked.length*100);
    });
    attendanceChart('chAttTrend',{
      type:'line',data:{labels:rangedDates,datasets:[{label:'Attendance %',data:trendVals,borderColor:'#4A6FA5',backgroundColor:'rgba(74,111,165,.12)',tension:.3,fill:true,pointRadius:3,spanGaps:false}]},
      options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,max:100,grid:{color:'#EEE3D0'}},x:{grid:{display:false},ticks:{font:{size:9},maxRotation:60}}}}
    });
    attendanceChart('chAttDonut',{
      type:'doughnut',data:{labels:['Present','Late','Absent','Unmarked'],datasets:[{data:[periodCounts.present,periodCounts.late,periodCounts.absent,periodCounts.unmarked],backgroundColor:['#3F6B4A','#B9902E','#9C3B3B','#9AA6B7'],borderWidth:2,borderColor:'#FFFDF8'}]},
      options:{responsive:true,maintainAspectRatio:false,cutout:'62%',plugins:{legend:{position:'bottom',labels:{boxWidth:10,font:{size:10.5}}}}}
    });
  }
}
