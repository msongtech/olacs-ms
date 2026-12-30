function examScoreOptionLabel(exam){
  return `${exam.name} - ${classLabel(exam.classKey)} - ${termDisplayName(exam.termId)} - ${exam.status}`;
}
function termScoreSlotLabel(slot){ return slot==='cat1' ? 'Mid' : slot==='cat2' ? 'End' : ''; }
function scoreBookHasValue(scoreBook, pupilId, subject){
  const v = scoreValueFromBook(scoreBook, pupilId, subject);
  return v !== undefined && v !== null && v !== '' && !isNaN(Number(v));
}
function examScoreDetails(score, exam){
  if(score === '' || score === null || score === undefined || isNaN(Number(score))){
    return {score:null, pct:null, grade:{l:'-', cls:'dash'}, remark:''};
  }
  const maxScore = maxScoreForExam(exam);
  const pct = Calc.round1((Number(score) / maxScore) * 100);
  const group = gradingGroupForExam(exam);
  return {score:Number(score), pct, grade:Calc.grade(pct, group), remark:Calc.remark(pct, group)};
}
function examCompletionStats(students, subjects, ck, exam, scoreBook){
  let expected = 0, recorded = 0;
  students.forEach(s=>{
    subjects.forEach(su=>{
      if(!studentTakesSubject(s, ck, su)) return;
      expected++;
      if(scoreBookHasValue(scoreBook, pupilScoreId(s), su)) recorded++;
    });
  });
  return { expected, recorded, pct: expected ? Calc.round1(recorded / expected * 100) : null };
}
function examScoreInputValue(scoreBook, student, subject){
  const v = scoreValueFromBook(scoreBook, pupilScoreId(student), subject);
  return v === undefined || v === null ? '' : v;
}
function termScoreSlotInputValue(student, subject, slot){
  const scores = student && student.scores && student.scores[subject];
  const value = scores && scores[slot];
  return value === undefined || value === null || value === '' ? '' : value;
}
function termScoreSlotHasValue(student, subject, slot){
  const value = termScoreSlotInputValue(student, subject, slot);
  return value !== '' && !isNaN(Number(value));
}
function normalizeUploadText(s){
  return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
}
function addUniqueUploadMatch(index, key, match){
  const normalized = String(key === null || key === undefined ? '' : key).trim().toUpperCase();
  if(!normalized) return;
  if(!Object.prototype.hasOwnProperty.call(index, normalized)) index[normalized] = match;
  else if(index[normalized] && index[normalized].student !== match.student) index[normalized] = null;
}
function lookupUploadMatch(index, key){
  const normalized = String(key || '').trim().toUpperCase();
  if(!normalized || !Object.prototype.hasOwnProperty.call(index, normalized)) return {found:false, match:null};
  const match = index[normalized];
  return match ? {found:true, match} : {found:true, ambiguous:true, match:null};
}
function resolveExamUploadPupil({idRaw, admNo, pupilName, rowNum, classById, classByAdm, classByName, termIndex, exam, errors}){
  if(!idRaw && !admNo){
    errors.push(`Row ${rowNum}: ${pupilName || 'unnamed row'} has no Pupil ID, so it is not a row from the downloaded template.`);
    return null;
  }
  const idMatch = idRaw ? lookupUploadMatch(classById, idRaw) : {found:false};
  const admMatch = admNo ? lookupUploadMatch(classByAdm, admNo) : {found:false};
  if(idMatch.ambiguous){ errors.push(`Row ${rowNum}: pupil ID "${idRaw}" matches more than one enrolled pupil.`); return null; }
  if(admMatch.ambiguous){ errors.push(`Row ${rowNum}: admission number "${admNo}" matches more than one enrolled pupil.`); return null; }
  const termIdMatch = idRaw ? (lookupUploadMatch(termIndex, idRaw).found ? lookupUploadMatch(termIndex, idRaw) : lookupUploadMatch(termIndex, `ADM:${idRaw}`)) : {found:false};
  const termAdmMatch = admNo ? lookupUploadMatch(termIndex, `ADM:${admNo}`) : {found:false};
  if(termIdMatch.ambiguous || termAdmMatch.ambiguous){ errors.push(`Row ${rowNum}: the supplied pupil identifier is ambiguous in this term.`); return null; }
  if(termIdMatch.match && termIdMatch.match.classKey !== exam.classKey){ errors.push(`Row ${rowNum}: ${pupilName || idRaw} belongs to ${classLabel(termIdMatch.match.classKey)}, not ${classLabel(exam.classKey)}.`); return null; }
  if(termAdmMatch.match && termAdmMatch.match.classKey !== exam.classKey){ errors.push(`Row ${rowNum}: ${pupilName || admNo} belongs to ${classLabel(termAdmMatch.match.classKey)}, not ${classLabel(exam.classKey)}.`); return null; }
  if(idRaw && !idMatch.found){
    errors.push(`Row ${rowNum}: pupil ID "${idRaw}" does not match an enrolled pupil in this class.`);
    return null;
  }
  if(admNo && !admMatch.found){
    errors.push(`Row ${rowNum}: admission number "${admNo}" does not match an enrolled pupil in this class.`);
    return null;
  }
  if(idMatch.match && admMatch.match && idMatch.match.student !== admMatch.match.student){
    errors.push(`Row ${rowNum}: pupil ID and admission number identify different pupils. Check the row against Enrollment.`);
    return null;
  }
  let match = idMatch.match || admMatch.match || null;
  if(!match && !idRaw && !admNo && pupilName){
    const nameMatch = lookupUploadMatch(classByName, normalizeUploadText(pupilName));
    if(nameMatch.ambiguous){ errors.push(`Row ${rowNum}: pupil name "${pupilName}" is not unique. Include a pupil ID or admission number.`); return null; }
    match = nameMatch.match;
  }
  if(!match){
    errors.push(`Row ${rowNum}: pupil not found in Enrollment. This pupil must first be enrolled through the Enrollment module.`);
    return null;
  }
  if(pupilName && normalizeUploadText(pupilName) !== normalizeUploadText(match.student.name)){
    errors.push(`Row ${rowNum}: pupil name does not match the supplied ID for ${match.student.name}.`);
    return null;
  }
  return match;
}
function normalizeTemplateHeader(s){
  return String(s || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
}
function uploadCellHasValue(v){
  return !(v === '' || v === null || v === undefined || (typeof v === 'string' && !v.trim()));
}
function uploadValue(row, names){
  row = row || {};
  for(const name of names){
    if(row[name] !== undefined) return row[name];
  }
  const wanted = names.map(normalizeTemplateHeader);
  const found = Object.keys(row).find(key=>wanted.includes(normalizeTemplateHeader(key)));
  if(found !== undefined) return row[found];
  return '';
}
const EXAM_SCORE_SUBJECT_HEADINGS = {
  'ENG':'Eng',
  'MAT':'Math',
  'MATH':'Math',
  'SCI':'Scie',
  'SS':'Soc',
  'SME':'SME',
  'S.M.E':'SME',
  'C.T.S':'CTS',
  'I.C.T':'ICT',
  'FR':'French',
  'FRE':'French',
  'CIN':'Civics',
  'E.A':'ExprArts',
  'H.E':'HomeEc',
  'T.S':'TechSt',
  'SP1':'SP1',
  'S.P1':'SP1',
  'SP2':'SP2',
  'S.P2':'SP2',
  'H.W':'Handwriting',
  'Pre- Maths & Science':'PreMathScie'
};
const EXAM_SCORE_SUBJECT_ALIASES = {
  'ENG':['Eng','English'],
  'MAT':['Math','Maths','Mathematics'],
  'MATH':['Math','Maths','Mathematics'],
  'SCI':['Scie','Sci','Science'],
  'SS':['Soc','Social Studies'],
  'SME':['SME','Social Moral Ed','Social and Moral Ed'],
  'S.M.E':['SME','Social Moral Ed','Social and Moral Ed'],
  'C.T.S':['CTS','Creative Tech Studies','Creative and Tech Studies'],
  'I.C.T':['ICT'],
  'FR':['French'],
  'FRE':['French'],
  'CIN':['Civics'],
  'E.A':['ExprArts','Expressive Arts'],
  'H.E':['HomeEc','Home Economics'],
  'T.S':['TechSt','Technology Studies'],
  'SP1':['SP1','Special Paper 1'],
  'S.P1':['SP1','Special Paper 1'],
  'SP2':['SP2','Special Paper 2'],
  'S.P2':['SP2','Special Paper 2'],
  'H.W':['Handwriting'],
  'Pre- Maths & Science':['PreMathScie','Pre Maths Science','Pre Maths and Science']
};
function compactSubjectLabel(s){
  const parts = String(s || '').replace(/&/g, ' and ').replace(/[^A-Za-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  if(!parts.length) return '';
  return parts.map(part=>{
    if(part.length <= 4) return part.toUpperCase();
    return part.charAt(0).toUpperCase() + part.slice(1, 5).toLowerCase();
  }).join('');
}
function scoreTemplateSubjectHeader(subject, used){
  const preferred = EXAM_SCORE_SUBJECT_HEADINGS[subject] || EXAM_SCORE_SUBJECT_HEADINGS[String(subject || '').toUpperCase()];
  let base = preferred || compactSubjectLabel(subject) || compactSubjectLabel(subjName(subject)) || String(subject || 'Subject').trim();
  if(['id','name','avg','average','total'].includes(normalizeTemplateHeader(base))) base += ' Score';
  let header = base;
  let n = 2;
  if(used){
    while(used.has(normalizeTemplateHeader(header))){
      header = `${base}${n++}`;
    }
    used.add(normalizeTemplateHeader(header));
  }
  return header;
}
function examTemplateSubjectColumns(subjects){
  const used = new Set();
  return subjects.map(subject=>({subject, header:scoreTemplateSubjectHeader(subject, used)}));
}
function examSubjectHeaderAliases(subject){
  const upper = String(subject || '').toUpperCase();
  const aliases = [subject, subjName(subject), scoreTemplateSubjectHeader(subject)];
  (EXAM_SCORE_SUBJECT_ALIASES[subject] || EXAM_SCORE_SUBJECT_ALIASES[upper] || []).forEach(a=>aliases.push(a));
  return aliases.filter(Boolean);
}
function examSubjectByHeader(subjects){
  const map = {};
  subjects.forEach(subject=>{
    examSubjectHeaderAliases(subject).forEach(alias=>{
      const key = normalizeTemplateHeader(alias);
      if(key) map[key] = subject;
    });
  });
  return map;
}
function parseExamScoreWorkbookMetadata(wb){
  const ws = wb && (wb.Sheets.Metadata || wb.Sheets['Exam Metadata']);
  if(!ws) return {};
  const rows = XLSX.utils.sheet_to_json(ws, {header:1, defval:''});
  const metadata = {};
  rows.forEach(row=>{
    const key = normalizeTemplateHeader(row && row[0]);
    if(key) metadata[key] = row[1];
  });
  return metadata;
}
function metadataValue(metadata, names){
  metadata = metadata || {};
  for(const name of names){
    const key = normalizeTemplateHeader(name);
    if(metadata[key] !== undefined) return metadata[key];
  }
  return '';
}
function validateExamScoreMetadata(metadata, exam){
  if(!metadata || !Object.keys(metadata).length) return [];
  const maxScore = maxScoreForExam(exam);
  const checks = [
    {label:'examination ID', names:['Examination ID','Exam ID'], expected:exam.id},
    {label:'academic year ID', names:['Academic Year ID'], expected:exam.academicYearId},
    {label:'term ID', names:['Term ID'], expected:exam.termId},
    {label:'class key', names:['Class Key'], expected:exam.classKey}
  ];
  const errors = [];
  checks.forEach(check=>{
    const actual = metadataValue(metadata, check.names);
    if(uploadCellHasValue(actual) && String(actual).trim() !== String(check.expected || '').trim()){
      errors.push(`Workbook metadata: ${check.label} does not match the selected exam.`);
    }
  });
  const maxRaw = metadataValue(metadata, ['Maximum Score','Max Score','Max']);
  if(uploadCellHasValue(maxRaw) && Number(maxRaw) !== maxScore){
    errors.push(`Workbook metadata: maximum score must be ${maxScore} for this exam.`);
  }
  return errors;
}
function examScoreUploadLooksLegacy(rows){
  const first = (rows || []).find(row=>row && Object.keys(row).some(key=>uploadCellHasValue(row[key]))) || {};
  return uploadCellHasValue(uploadValue(first, ['Subject Code','Subject'])) || uploadCellHasValue(uploadValue(first, ['Score','Mark','Marks']));
}
function updateExamScoreRow(student, subject, exam, scoreBook, termScoreSlot){
  const scoreId = pupilScoreId(student);
  const score = termScoreSlot ? termScoreSlotInputValue(student, subject, termScoreSlot) : scoreValueFromBook(scoreBook, scoreId, subject);
  const scoreContext = termScoreSlot ? {...exam, maxScore:Calc.maxScoreFor(exam.classKey), gradingGroup:Calc.groupFor(exam.classKey)} : exam;
  const d = examScoreDetails(score, scoreContext);
  const key = `${scoreId}::${subject}`;
  const pctCell = Array.from(document.querySelectorAll('[data-exam-pct]')).find(cell=>cell.dataset.examPct === key);
  const gradeCell = Array.from(document.querySelectorAll('[data-exam-grade]')).find(cell=>cell.dataset.examGrade === key);
  const remarkCell = Array.from(document.querySelectorAll('[data-exam-remark]')).find(cell=>cell.dataset.examRemark === key);
  if(pctCell) pctCell.textContent = d.pct !== null ? d.pct + '%' : '-';
  if(gradeCell) gradeCell.innerHTML = `<span class="badge grade-${d.grade.cls}">${d.grade.l}</span>`;
  if(remarkCell) remarkCell.textContent = d.remark || '-';
}

async function examVisibleList(){
  const exams = await visibleExamsForSession(await loadExams());
  return exams.filter(ex=>ex.status !== 'Archived').sort((a,b)=>{
    if((a.termId || '') !== (b.termId || '')) return (b.createdAt || 0) - (a.createdAt || 0);
    return String(a.name || '').localeCompare(String(b.name || ''));
  });
}

async function renderScoreEntry(){
  return renderExamScoreWorkspace();
}

async function renderExamScoreWorkspace(){
  const main = document.getElementById('mainArea');
  if(!roleAllows('scoreentry')){
    main.innerHTML = `<div class="page-head"><div><h1>Score Entry</h1></div></div><div class="empty-note">You do not have access to this exam function.</div>`;
    return;
  }

  const exams = await examVisibleList();
  if(!exams.length){
    main.innerHTML = `
      <div class="page-head"><div><h1>Score Entry</h1><div class="meta">Create an exam before entering marks</div></div></div>
      <div class="empty-note">&#8505;&nbsp; No active or draft exams are visible for your account. Create an exam first, then return here to enter or upload scores.</div>
      ${roleAllows('examinations') ? `<button class="btn sm" id="goCreateExam">Go to Exams</button>` : ''}
    `;
    const goBtn = document.getElementById('goCreateExam');
    if(goBtn) goBtn.onclick = ()=>goPage('examinations');
    return;
  }

  let exam = exams.find(ex=>ex.id === App.seSelectedExamId);
  if(!exam){
    exam = exams.find(ex=>ex.termId === App.currentTermId && ex.classKey === App.currentClass) || exams[0];
    App.seSelectedExamId = exam.id;
  }
  if(App.seTermScoreSlotExamId !== exam.id){
    App.seTermScoreSlotExamId = exam.id;
    App.seTermScoreSlot = exam.type==='Mid-Term' ? 'cat1' : exam.type==='End of Term' ? 'cat2' : '';
  }
  const termScoreSlot = App.seTermScoreSlot || '';
  App.currentClass = exam.classKey;
  const ck = exam.classKey;
  const subjects = subjectsFor(ck);
  if(App.seSubjectSelectionExamId !== exam.id || !Array.isArray(App.seSelectedSubjects)){
    App.seSelectedSubjects = subjects.slice();
    App.seSubjectSelectionExamId = exam.id;
  } else {
    App.seSelectedSubjects = App.seSelectedSubjects.filter(subject=>subjects.includes(subject));
  }
  const activeSubjects = App.seSelectedSubjects.slice();
  const allSubjectsSelected = subjects.length > 0 && activeSubjects.length === subjects.length;
  const students = await loadClassData(exam.termId, ck);
  const scoreBook = await loadExamScores(exam.id);
  const maxScore = maxScoreForExam(exam);
  const entryMaxScore = termScoreSlot ? Calc.maxScoreFor(ck) : maxScore;
  const scoreDetailExam = termScoreSlot ? {...exam, maxScore:entryMaxScore, gradingGroup:Calc.groupFor(ck)} : exam;
  const canEditScores = exam.status === 'Active' && roleAllows('scoreentry');
  const canUploadScores = exam.status === 'Active' && roleAllows('scoreentry');
  const completion = examCompletionStats(students, subjects, ck, exam, scoreBook);
  const selectedRecorded = activeSubjects.reduce((total, su)=>total + students.filter(s=>studentTakesSubject(s, ck, su) && (termScoreSlot ? termScoreSlotHasValue(s, su, termScoreSlot) : scoreBookHasValue(scoreBook, pupilScoreId(s), su))).length, 0);
  const selectedExpected = activeSubjects.reduce((total, su)=>total + students.filter(s=>studentTakesSubject(s, ck, su)).length, 0);
  const selectedRecordedLabel = termScoreSlot ? termScoreSlotLabel(termScoreSlot)+' Marks' : allSubjectsSelected ? 'All Subjects' : activeSubjects.length+' Subject(s) Selected';
  const tid = 'examScoreEntryTable';
  const st = TableUI.state(tid, {pageSize:20});
  const sectionFilterOptions = Array.from(new Set(students.map(s=>String(s.section || '').trim()).filter(Boolean))).sort((a,b)=>a.localeCompare(b)).map(section=>({value:section,label:section}));
  const withIdx = students.map((s,i)=>{
    const rowSubjects = activeSubjects.filter(su=>studentTakesSubject(s, ck, su));
    const recordedSubjects = rowSubjects.filter(su=>termScoreSlot ? termScoreSlotHasValue(s, su, termScoreSlot) : scoreBookHasValue(scoreBook, pupilScoreId(s), su));
    const scoreStatus = !rowSubjects.length ? 'N/A' : recordedSubjects.length===rowSubjects.length ? 'Complete' : recordedSubjects.length ? 'Partial' : 'Missing';
    return {s,i,sectionFilter:String(s.section || '').trim(),scoreStatus};
  }).filter(x=>matchesSearch(x.s));
  const filtered = TableUI.filterSort(withIdx, st, {searchFields:[x=>x.s.name, x=>x.s.admNo, x=>x.s.section]});
  const pg = TableUI.paginate(filtered, st);

  main.innerHTML = `
    <div class="page-head">
      <div><h1>Score Entry</h1><div class="meta">Choose an exam and one or more subjects, then enter scores for enrolled pupils</div></div>
      <div class="head-actions">
        <button class="btn line sm" id="downloadExamTemplateBtn">Download Exam Score Template</button>
        <button class="btn gold sm" id="uploadExamScoresBtn" ${canUploadScores?'':'disabled'}>Upload Scores</button>
        <input type="file" id="uploadExamScoresInput" accept=".xlsx,.xls,.csv" style="display:none;">
      </div>
    </div>
    ${exam.status !== 'Active' ? `<div class="empty-note">&#9888;&nbsp; This exam is ${exam.status}. Scores can be viewed, but editing and upload are available only while the exam status is Active.</div>` : ''}
    <div class="panel">
      <h2>Exam Context</h2>
      <div class="field-grid">
        <div class="field"><label>Select Examination</label><select id="seExamSelect">${exams.map(ex=>`<option value="${ex.id}" ${ex.id===exam.id?'selected':''}>${examEsc(examScoreOptionLabel(ex))}</option>`).join('')}</select></div>
        <div class="field se-subject-picker-field">
          <label>Select Subjects</label>
          <label class="se-subject-all"><input type="checkbox" id="seSelectAllSubjects" ${allSubjectsSelected?'checked':''}> All subjects</label>
          <div class="se-subject-options">${subjects.map(su=>`<label class="se-subject-option"><input type="checkbox" class="seSubjectCheck" value="${examEsc(su)}" ${activeSubjects.includes(su)?'checked':''}> ${examEsc(subjName(su))}</label>`).join('') || '<span class="se-subject-empty">No subjects are configured for this class.</span>'}</div>
        </div>
        <div class="field se-term-slot-field">
          <label>Term report score slot</label>
          <div class="se-term-slot-options">
            <label class="se-term-slot-option"><input type="checkbox" id="seTermSlotMid" ${termScoreSlot==='cat1'?'checked':''} ${canEditScores?'':'disabled'}> Mid</label>
            <label class="se-term-slot-option"><input type="checkbox" id="seTermSlotEnd" ${termScoreSlot==='cat2'?'checked':''} ${canEditScores?'':'disabled'}> End</label>
          </div>
          <div class="panel-sub">Select Mid or End to edit that saved term mark in the score cells. Cell edits save to the selected term slot; uploaded exam scores stay in the exam scorebook and also update the selected slot.</div>
        </div>
        <div class="field"><label>Academic Year</label><input value="${examEsc(exam.academicYear || termAcademicYearName(termById(exam.termId)))}" disabled></div>
        <div class="field"><label>Term</label><input value="${examEsc(termDisplayName(exam.termId))}" disabled></div>
        <div class="field"><label>Class</label><input value="${examEsc(classLabel(ck))}" disabled></div>
        <div class="field"><label>Maximum Score</label><input value="${entryMaxScore}" disabled></div>
      </div>
      <div class="panel-sub">${examEsc(exam.name)} uses ${examEsc((((SETTINGS && SETTINGS.gradingGroups) || DEFAULT_GRADING_GROUPS)[gradingGroupForExam(exam)] || {}).label || gradingGroupForExam(exam))}. Sections are shown below for reference only.</div>
    </div>
    <div class="stat-grid">
      <div class="stat-card"><div class="label">Pupils Loaded</div><div class="value">${students.length}</div></div>
      <div class="stat-card"><div class="label">${selectedRecordedLabel}</div><div class="value">${selectedRecorded}<small>/${selectedExpected}</small></div></div>
      <div class="stat-card"><div class="label">Exam Completion</div><div class="value">${completion.pct !== null ? completion.pct + '<small>%</small>' : '-'}</div></div>
      <div class="stat-card"><div class="label">Status</div><div class="value" style="font-size:16px;">${examEsc(exam.status)}</div></div>
    </div>
    ${!students.length ? `<div class="empty-note">No pupils are enrolled in ${examEsc(classLabel(ck))} for ${examEsc(termDisplayName(exam.termId))}. Scores cannot create pupils; enroll pupils first.</div>` : ''}
    <div class="panel">
      <h2>Online Score Entry</h2>
      <div class="panel-sub">Enter scores for ${allSubjectsSelected?'all subjects':activeSubjects.length?`${activeSubjects.length} selected subject(s)`:'the selected subjects'} across the pupil roster. Use each pupil's Report details button for term-level attendance, behaviour and comments.</div>
      ${TableUI.toolbarHtml(tid, {placeholder:'Search pupils...',filterOptions:[
        {key:'sectionFilter',label:'All sections',options:sectionFilterOptions},
        {key:'scoreStatus',label:'Any score status',options:['Complete','Partial','Missing','N/A']}
      ]})}
      <div class="table-wrap freeze-col"><table id="examScoreTable">
        <thead><tr><th class="sn-th" rowspan="2">SN</th><th class="left freeze-name" rowspan="2">Pupil</th><th rowspan="2">Section</th><th rowspan="2">Report details</th>${activeSubjects.map(su=>`<th colspan="4">${examEsc(subjName(su))}</th>`).join('')}</tr><tr>${activeSubjects.map(()=>`<th>${termScoreSlot?termScoreSlotLabel(termScoreSlot)+' Score':'Score'}</th><th>%</th><th>Grade</th><th class="left">Remark</th>`).join('')}</tr></thead>
        <tbody id="examScoreBody"></tbody>
      </table></div>
      ${TableUI.paginationHtml(tid, pg)}
    </div>
  `;

  optionalChangeTarget('seExamSelect').onchange = e=>{
    App.seSelectedExamId = e.target.value;
    App.seSubjectSelectionExamId = '';
    App.seTermScoreSlotExamId = '';
    renderExamScoreWorkspace();
  };
  optionalChangeTarget('seSelectAllSubjects').onchange = e=>{
    App.seSelectedSubjects = e.target.checked ? subjects.slice() : [];
    renderExamScoreWorkspace();
  };
  document.querySelectorAll('.seSubjectCheck').forEach(input=>{
    input.onchange = ()=>{
      App.seSelectedSubjects = Array.from(document.querySelectorAll('.seSubjectCheck:checked')).map(checked=>checked.value);
      renderExamScoreWorkspace();
    };
  });
  optionalChangeTarget('seTermSlotMid').onchange = e=>{
    App.seTermScoreSlot = e.target.checked ? 'cat1' : (App.seTermScoreSlot==='cat1' ? '' : App.seTermScoreSlot);
    renderExamScoreWorkspace();
  };
  optionalChangeTarget('seTermSlotEnd').onchange = e=>{
    App.seTermScoreSlot = e.target.checked ? 'cat2' : (App.seTermScoreSlot==='cat2' ? '' : App.seTermScoreSlot);
    renderExamScoreWorkspace();
  };
  document.getElementById('downloadExamTemplateBtn').onclick = ()=>downloadExamScoreTemplate(exam, activeSubjects, students, scoreBook);
  document.getElementById('uploadExamScoresBtn').onclick = ()=>{
    if(!canUploadScores){ alert('This exam is not open for score upload.'); return; }
    if(!students.length){ alert('Enroll pupils into this class first.'); return; }
    document.getElementById('uploadExamScoresInput').click();
  };
  optionalChangeTarget('uploadExamScoresInput').onchange = e=>handleExamScoreUpload(e, exam, subjects, students, scoreBook, ()=>renderExamScoreWorkspace());

  const body = document.getElementById('examScoreBody');
  if(!activeSubjects.length){
    body.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:20px;color:var(--ink-soft);">Select at least one subject to display score columns.</td></tr>`;
    TableUI.wire(tid, ()=>renderExamScoreWorkspace());
    return;
  }
  body.innerHTML = pg.pageRows.map(({s,i})=>{
    const scoreId = pupilScoreId(s);
    const cells = activeSubjects.map(su=>{
      if(!studentTakesSubject(s, ck, su)) return '<td class="subj-na">N/A</td><td class="subj-na">N/A</td><td class="subj-na">N/A</td><td class="left subj-na">Optional subject not selected</td>';
      const score = termScoreSlot ? termScoreSlotInputValue(s, su, termScoreSlot) : examScoreInputValue(scoreBook, s, su);
      const d = examScoreDetails(score, scoreDetailExam);
      return `<td class="subj-cell"><input type="number" min="0" max="${entryMaxScore}" data-examscore="${examEsc(scoreId)}" data-i="${i}" data-subj="${examEsc(su)}" value="${examEsc(score)}" ${canEditScores?'':'disabled'}></td>
        <td class="num" data-exam-pct="${examEsc(scoreId)}::${examEsc(su)}">${d.pct !== null ? d.pct + '%' : '-'}</td>
        <td data-exam-grade="${examEsc(scoreId)}::${examEsc(su)}"><span class="badge grade-${d.grade.cls}">${d.grade.l}</span></td>
        <td class="left" data-exam-remark="${examEsc(scoreId)}::${examEsc(su)}">${examEsc(d.remark || '-')}</td>`;
    }).join('');
    return `<tr data-score-row="${examEsc(scoreId)}"><td class="sn-cell">${i+1}</td><td class="name-cell freeze-name">${examEsc(s.name)}${s.admNo?`<div style="font-weight:400;color:var(--ink-soft);font-size:11px;">Adm. ${examEsc(s.admNo)}</div>`:''}</td><td class="num">${examEsc(s.section || '-')}</td><td><button class="edit-col-btn" data-report-details="${i}">Edit report details</button></td>${cells}</tr>`;
  }).join('') || `<tr><td colspan="${4 + activeSubjects.length*4}" style="text-align:center;padding:20px;color:var(--ink-soft);">No pupils match.</td></tr>`;
  TableUI.wire(tid, ()=>renderExamScoreWorkspace());

  body.querySelectorAll('[data-report-details]').forEach(btn=>{
    btn.disabled = !roleAllows('scoreentry');
    btn.onclick = ()=>openStudentTermDetailsModal(students[+btn.dataset.reportDetails], exam.termId, ck, ()=>renderExamScoreWorkspace());
  });

  const inputs = Array.from(body.querySelectorAll('input[data-examscore]'));
  inputs.forEach((inp, pos)=>{
    markScoreValidity(inp, entryMaxScore);
    inp.addEventListener('input', ()=>markScoreValidity(inp, entryMaxScore));
    inp.addEventListener('change', async ()=>{
      if(!markScoreValidity(inp, entryMaxScore)){ alert(`Score entered exceeds the maximum allowed score of ${entryMaxScore}.`); inp.focus(); return; }
      const student = students[+inp.dataset.i];
      const val = inp.value === '' ? null : Calc.round1(Math.max(0, Math.min(entryMaxScore, Number(inp.value))));
      if(termScoreSlot){
        student.scores=student.scores || {};
        student.scores[inp.dataset.subj]=student.scores[inp.dataset.subj] || {};
        student.scores[inp.dataset.subj][termScoreSlot]=val;
        await saveClassData(exam.termId, ck);
        await logAction(`Updated ${termScoreSlotLabel(termScoreSlot)} term mark for ${student.name}`);
      } else {
        setScoreValueInBook(scoreBook, pupilScoreId(student), inp.dataset.subj, val);
        await saveExamScores(exam.id, scoreBook);
        await logAction(`Updated ${exam.name} score for ${student.name}`);
      }
      updateExamScoreRow(student, inp.dataset.subj, exam, scoreBook, termScoreSlot);
    });
    inp.addEventListener('keydown', e=>{
      if(e.key === 'Enter' || e.key === 'ArrowDown'){
        if(!markScoreValidity(inp, entryMaxScore)){ e.preventDefault(); alert(`Score entered exceeds the maximum allowed score of ${entryMaxScore}.`); return; }
        e.preventDefault();
        // Stay in the same subject column and move down a pupil (Tab still moves across).
        const column = [...inputs].filter(x=>x.dataset.subj===inp.dataset.subj);
        const next = column[column.indexOf(inp)+1];
        if(next){ next.focus(); next.select(); }
      } else if(e.key === 'ArrowUp'){
        e.preventDefault();
        const column = [...inputs].filter(x=>x.dataset.subj===inp.dataset.subj);
        const prev = column[column.indexOf(inp)-1];
        if(prev){ prev.focus(); prev.select(); }
      }
    });
  });
}

function openStudentTermDetailsModal(student, termId, classKey, onSaved){
  if(!student) return;
  const attendanceOptions=['Excellent','Very Good','Good'];
  const ratingOptions=['Excellent','Very Good','Good','Average','Not Good'];
  const selectHtml=(id,label,options,value)=>`<div class="field"><label>${label}</label><select id="${id}"><option value="" ${!value?'selected':''}>—</option>${options.map(option=>`<option value="${examEsc(option)}" ${value===option?'selected':''}>${examEsc(option)}</option>`).join('')}</select></div>`;
  document.getElementById('modalCard').className='modal wide';
  document.getElementById('modalCard').innerHTML=`
    <div class="modal-head"><div><h3>Report details</h3><div class="sub">${examEsc(student.name)} &middot; ${examEsc(termDisplayName(termId))}</div></div><button class="modal-close" id="stdClose">&times;</button></div>
    <div class="modal-body">
      <div class="empty-note">Attendance, conduct, homework, behaviour and comments belong to this pupil's term record and appear on report cards. They are shared across exams in this term.</div>
      <div class="field-grid">
        ${selectHtml('stdAttendance','Attendance',attendanceOptions,student.attendance||'')}
        ${selectHtml('stdConduct','Conduct',ratingOptions,student.conduct||'')}
        ${selectHtml('stdHomework','Homework',ratingOptions,student.homework||'')}
        ${selectHtml('stdBehaviour','Behaviour',ratingOptions,student.behaviour||'')}
      </div>
      <div class="field" style="margin-bottom:12px;"><label>Teacher's comment</label><textarea id="stdTeacherComment">${examEsc(student.teacherComment||'')}</textarea></div>
      <div class="field" style="margin-bottom:14px;"><label>Head teacher's comment</label><textarea id="stdHeadComment">${examEsc(student.headComment||'')}</textarea></div>
      <div class="modal-actions"><button class="btn line sm" id="stdCancel">Cancel</button><button class="btn sm" id="stdSave">Save report details</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('stdClose').onclick=closeModal;
  document.getElementById('stdCancel').onclick=closeModal;
  document.getElementById('stdSave').onclick=async ()=>{
    student.attendance=document.getElementById('stdAttendance').value;
    student.conduct=document.getElementById('stdConduct').value;
    student.homework=document.getElementById('stdHomework').value;
    student.behaviour=document.getElementById('stdBehaviour').value;
    student.teacherComment=document.getElementById('stdTeacherComment').value.trim();
    student.headComment=document.getElementById('stdHeadComment').value.trim();
    await saveClassData(termId,classKey);
    await logAction(`Updated report details for ${student.name}`);
    closeModal();
    if(onSaved) onSaved();
  };
}

function downloadExamScoreTemplate(exam, subjects, students, scoreBook){
  if(typeof XLSX === 'undefined'){ alert('Excel library did not load. Check your connection and try again.'); return; }
  if(!students.length){ alert('No pupils are enrolled in this exam class yet.'); return; }
  const maxScore = maxScoreForExam(exam);
  const subjectColumns = examTemplateSubjectColumns(subjects);
  const headers = ['Pupil ID','Admission No','Name'].concat(subjectColumns.map(col=>col.header));
  const rows = students.map(s=>{
    const row = {'Pupil ID': s.id || '', 'Admission No': s.admNo || '', 'Name': s.name};
    subjectColumns.forEach(col=>{
      row[col.header] = studentTakesSubject(s, exam.classKey, col.subject) ? examScoreInputValue(scoreBook, s, col.subject) : '';
    });
    return row;
  });
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows, {header:headers});
  ws['!cols'] = headers.map((h,i)=>({wch: i < 3 ? Math.max(14, h.length + 8) : Math.max(9, h.length + 2)}));
  XLSX.utils.book_append_sheet(wb, ws, 'Scores');
  const sections = Array.from(new Set(students.map(s=>s.section).filter(Boolean))).join(', ');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['Field','Value'],
    ['Examination ID', exam.id],
    ['Exam Name', exam.name],
    ['Academic Year ID', exam.academicYearId],
    ['Academic Year', exam.academicYear],
    ['Term ID', exam.termId],
    ['Term', termDisplayName(exam.termId)],
    ['Class Key', exam.classKey],
    ['Class', classLabel(exam.classKey)],
    ['Sections Included', sections || '-'],
    ['Maximum Score', maxScore],
    ['Required Columns', headers.join(', ')],
    ['Template Format', 'One pupil per row: Pupil ID, Admission No, Name, then subject score columns. Use the supplied IDs unchanged; Average and total are calculated by the system.']
  ]), 'Metadata');
  const subjectMap = [['Column','Subject Code','Subject Name','Maximum Score']].concat(subjectColumns.map(col=>[col.header, col.subject, subjName(col.subject), maxScore]));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(subjectMap), 'Subjects');
  const filename = `Exam_Score_Template_${safeKey(exam.name).toLowerCase()}_${safeKey(classLabel(exam.classKey)).toLowerCase()}.xlsx`;
  XLSX.writeFile(wb, filename);
}

async function buildTermPupilIndex(termId){
  const byId = {};
  for(const ck of academicClassKeys({includeArchived:true})){
    const roster = await loadClassData(termId, ck);
    roster.forEach(s=>{
      const match = {student:s, classKey:ck};
      addUniqueUploadMatch(byId, s.id, match);
      addUniqueUploadMatch(byId, pupilScoreId(s), match);
      if(s.admNo) addUniqueUploadMatch(byId, `ADM:${s.admNo}`, match);
    });
  }
  return byId;
}

async function handleExamScoreUpload(e, exam, subjects, students, scoreBook, onDone){
  const file = e.target.files[0];
  e.target.value = '';
  if(!file) return;
  if(typeof XLSX === 'undefined'){ alert('Excel library did not load. Check your connection and try again.'); return; }
  let rows, metadata = {};
  try{
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, {type:'array'});
    const ws = wb.Sheets[wb.SheetNames[0]];
    rows = XLSX.utils.sheet_to_json(ws, {defval:''});
    metadata = parseExamScoreWorkbookMetadata(wb);
  }catch(err){
    alert('Could not read that file. Please use the downloaded exam template.');
    return;
  }
  const result = await validateExamScoreRows(rows, exam, subjects, students, scoreBook, metadata);
  showExamUploadSummary(result, exam, scoreBook, onDone);
}

async function validateExamScoreRows(rows, exam, subjects, students, scoreBook, metadata){
  const metadataErrors = validateExamScoreMetadata(metadata, exam);
  if(metadataErrors.length) return {errors:metadataErrors, duplicates:[], alreadyPresent:[], warnings:[], newRows:[], conflictRows:[]};
  if(examScoreUploadLooksLegacy(rows)) return validateLegacyExamScoreRows(rows, exam, subjects, students, scoreBook);
  return validateWideExamScoreRows(rows, exam, subjects, students, scoreBook);
}

async function validateWideExamScoreRows(rows, exam, subjects, students, scoreBook){
  const maxScore = maxScoreForExam(exam);
  const classById = {}, classByAdm = {}, classByName = {};
  students.forEach((s,i)=>{
    const match = {student:s, idx:i};
    addUniqueUploadMatch(classById, s.id, match);
    addUniqueUploadMatch(classById, pupilScoreId(s), match);
    addUniqueUploadMatch(classById, s.admNo, match);
    if(s.admNo) addUniqueUploadMatch(classByAdm, s.admNo, match);
    const nameKey = normalizeUploadText(s.name);
    if(nameKey) addUniqueUploadMatch(classByName, nameKey, match);
  });
  const termIndex = await buildTermPupilIndex(exam.termId);
  const subjectByHeader = examSubjectByHeader(subjects);
  examTemplateSubjectColumns(subjects).forEach(col=>{
    subjectByHeader[normalizeTemplateHeader(col.header)] = col.subject;
  });
  const errors = [], duplicates = [], alreadyPresent = [], warnings = [], newRows = [], conflictRows = [];
  const seenPupils = new Set(), seenExpected = new Set();
  if(!Array.isArray(rows) || !rows.length){
    errors.push('The uploaded file has no score rows.');
    return {errors, duplicates, alreadyPresent, warnings, newRows, conflictRows};
  }

  const firstDataRow = rows.find(row=>row && Object.keys(row).some(key=>uploadCellHasValue(row[key]))) || rows[0] || {};
  const reserved = new Set(['id','pupilid','pupilno','studentid','studentno','admissionno','admissionnumber','admno','name','pupilname','studentname','avg','average','total']);
  const subjectColumns = [];
  Object.keys(firstDataRow || {}).forEach(header=>{
    const key = normalizeTemplateHeader(header);
    if(reserved.has(key)) return;
    const subject = subjectByHeader[key];
    if(subject && !subjectColumns.some(col=>col.subject === subject)) subjectColumns.push({header, subject});
  });
  if(!subjectColumns.length){
    errors.push('No subject score columns were found. Use columns like ID, Name, Eng, Math, Scie.');
    return {errors, duplicates, alreadyPresent, warnings, newRows, conflictRows};
  }
  subjects.forEach(su=>{
    if(!subjectColumns.some(col=>col.subject === su)) warnings.push(`Missing subject column: ${subjName(su)}.`);
  });

  rows.forEach((row, idx)=>{
    const rowNum = idx + 2;
    const idRaw = String(uploadValue(row, ['ID','Pupil ID','PupilId','Student ID','Student No','Pupil No'])).trim();
    const admNo = String(uploadValue(row, ['Admission No','Admission Number','Adm No'])).trim();
    const pupilName = String(uploadValue(row, ['Name','Pupil Name','Student Name'])).trim();
    const hasScores = subjectColumns.some(col=>uploadCellHasValue(uploadValue(row, [col.header])));
    if(!idRaw && !admNo && !pupilName && !hasScores) return;

    const match = resolveExamUploadPupil({idRaw, admNo, pupilName, rowNum, classById, classByAdm, classByName, termIndex, exam, errors});
    if(!match) return;

    const student = match.student;
    const scoreId = pupilScoreId(student);
    if(seenPupils.has(scoreId)){
      duplicates.push(`Row ${rowNum}: duplicate score row for ${student.name}.`);
      return;
    }
    seenPupils.add(scoreId);
    subjectColumns.forEach(col=>{
      const raw = uploadValue(row, [col.header]);
      if(!studentTakesSubject(student, exam.classKey, col.subject)){
        if(uploadCellHasValue(raw)) errors.push(`Row ${rowNum}: ${student.name} is not enrolled for ${subjName(col.subject)}.`);
        return;
      }
      const dupKey = scoreId + '::' + col.subject;
      seenExpected.add(dupKey);
      if(!uploadCellHasValue(raw)) return;
      const n = Number(raw);
      if(isNaN(n) || n < 0 || n > maxScore){
        errors.push(`Row ${rowNum}: ${subjName(col.subject)} score "${raw}" is invalid. It must be between 0 and ${maxScore}.`);
        return;
      }
      const entry = {pupilId:scoreId, subject:col.subject, score:Calc.round1(n), studentName:student.name, subjectLabel:subjName(col.subject), existing:scoreValueFromBook(scoreBook, scoreId, col.subject)};
      if(scoreBookHasValue(scoreBook, scoreId, col.subject)){
        if(Number(entry.existing) === entry.score) alreadyPresent.push(entry);
        else conflictRows.push(entry);
      }
      else newRows.push(entry);
    });
  });

  students.forEach(s=>{
    const scoreId = pupilScoreId(s);
    if(!seenPupils.has(scoreId)) warnings.push(`Missing template row: ${s.name}.`);
    subjects.forEach(su=>{
      if(!studentTakesSubject(s, exam.classKey, su)) return;
      const hasColumn = subjectColumns.some(col=>col.subject === su);
      if(hasColumn && !seenExpected.has(scoreId + '::' + su) && seenPupils.has(scoreId)){
        warnings.push(`Missing score cell: ${s.name} / ${subjName(su)}.`);
      }
    });
  });
  return {errors, duplicates, alreadyPresent, warnings, newRows, conflictRows};
}

async function validateLegacyExamScoreRows(rows, exam, subjects, students, scoreBook){
  const maxScore = maxScoreForExam(exam);
  const classById = {}, classByAdm = {}, classByName = {};
  students.forEach((s,i)=>{
    const match = {student:s, idx:i};
    addUniqueUploadMatch(classById, s.id, match);
    addUniqueUploadMatch(classById, pupilScoreId(s), match);
    addUniqueUploadMatch(classById, s.admNo, match);
    if(s.admNo) addUniqueUploadMatch(classByAdm, s.admNo, match);
    if(s.name) addUniqueUploadMatch(classByName, normalizeUploadText(s.name), match);
  });
  const termIndex = await buildTermPupilIndex(exam.termId);
  const subjectByKey = {};
  subjects.forEach(su=>{
    subjectByKey[su.toUpperCase()] = su;
    subjectByKey[subjName(su).toLowerCase()] = su;
  });

  const errors = [], duplicates = [], alreadyPresent = [], warnings = [], newRows = [], conflictRows = [];
  const seen = new Set(), seenExpected = new Set();
  if(!Array.isArray(rows) || !rows.length){
    errors.push('The uploaded file has no score rows.');
    return {errors, duplicates, alreadyPresent, warnings, newRows, conflictRows};
  }

  rows.forEach((row, idx)=>{
    const rowNum = idx + 2;
    const examId = String(uploadValue(row, ['Examination ID','Exam ID','ExamId'])).trim();
    const pupilIdRaw = String(uploadValue(row, ['Pupil ID','PupilId','Student ID'])).trim();
    const admNo = String(uploadValue(row, ['Admission No','Admission Number','Adm No'])).trim();
    const pupilName = String(uploadValue(row, ['Pupil Name','Student Name','Name'])).trim();
    const subjectRaw = String(uploadValue(row, ['Subject Code','Subject'])).trim();
    const maxRaw = uploadValue(row, ['Maximum Score','Max Score','Max']);
    const scoreRaw = uploadValue(row, ['Score','Mark','Marks']);

    if(examId && examId !== exam.id){ errors.push(`Row ${rowNum}: examination ID does not match the selected exam.`); return; }
    const match = resolveExamUploadPupil({idRaw:pupilIdRaw, admNo, pupilName, rowNum, classById, classByAdm, classByName, termIndex, exam, errors});
    if(!match) return;
    const student = match.student;
    const scoreId = pupilScoreId(student);
    const subject = subjectByKey[subjectRaw.toUpperCase()] || subjectByKey[subjectRaw.toLowerCase()];
    if(!subject){ errors.push(`Row ${rowNum}: subject "${subjectRaw}" is not valid for ${classLabel(exam.classKey)}.`); return; }
    if(!studentTakesSubject(student, exam.classKey, subject)){ errors.push(`Row ${rowNum}: ${student.name} is not enrolled for ${subjName(subject)}.`); return; }
    if(maxRaw !== '' && maxRaw !== null && maxRaw !== undefined && Number(maxRaw) !== maxScore){
      errors.push(`Row ${rowNum}: maximum score must be ${maxScore} for this exam.`);
      return;
    }
    const dupKey = scoreId + '::' + subject;
    seenExpected.add(dupKey);
    if(seen.has(dupKey)){ duplicates.push(`Row ${rowNum}: duplicate score row for ${student.name} / ${subjName(subject)}.`); return; }
    seen.add(dupKey);
    if(scoreRaw === '' || scoreRaw === null || scoreRaw === undefined) return;
    const n = Number(scoreRaw);
    if(isNaN(n) || n < 0 || n > maxScore){
      errors.push(`Row ${rowNum}: score "${scoreRaw}" is invalid. It must be between 0 and ${maxScore}.`);
      return;
    }
    const entry = {pupilId:scoreId, subject, score:Calc.round1(n), studentName:student.name, subjectLabel:subjName(subject), existing:scoreValueFromBook(scoreBook, scoreId, subject)};
    if(scoreBookHasValue(scoreBook, scoreId, subject)){
      if(Number(entry.existing) === entry.score) alreadyPresent.push(entry);
      else conflictRows.push(entry);
    }
    else newRows.push(entry);
  });

  students.forEach(s=>{
    subjects.forEach(su=>{
      if(!studentTakesSubject(s, exam.classKey, su)) return;
      const key = pupilScoreId(s) + '::' + su;
      if(!seenExpected.has(key)) warnings.push(`Missing template row: ${s.name} / ${subjName(su)}.`);
    });
  });
  return {errors, duplicates, alreadyPresent, warnings, newRows, conflictRows};
}

async function saveExamScoreRows(rows, exam, scoreBook){
  rows.forEach(r=>setScoreValueInBook(scoreBook, r.pupilId, r.subject, r.score));
  await saveExamScores(exam.id, scoreBook);
  await saveExamScoresToTermSlot(rows,exam);
}

async function saveExamScoresToTermSlot(rows, exam){
  const slot=App.seTermScoreSlot;
  if(!slot || !Array.isArray(rows) || !rows.length) return;
  const students=await loadClassData(exam.termId,exam.classKey);
  const byId=new Map(students.map(student=>[pupilScoreId(student),student]));
  let changed=false;
  rows.forEach(row=>{
    const student=byId.get(String(row.pupilId));
    if(!student || !studentTakesSubject(student,exam.classKey,row.subject)) return;
    student.scores=student.scores || {};
    student.scores[row.subject]=student.scores[row.subject] || {};
    student.scores[row.subject][slot]=row.score;
    changed=true;
  });
  if(changed) await saveClassData(exam.termId,exam.classKey);
}

function showExamUploadSummary(result, exam, scoreBook, onDone){
  const {errors, duplicates, alreadyPresent = [], warnings, newRows, conflictRows} = result;
  const canGoEnrollment = errors.some(err=>String(err).includes('Enrollment module')) && roleAllows('enrollment');
  const canApplyExistingToTermSlot = !!(App.seTermScoreSlot && alreadyPresent.length);
  document.getElementById('modalCard').className = 'modal wide';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Upload Scores Preview</h3><div class="sub">${examEsc(exam.name)} - ${examEsc(classLabel(exam.classKey))}</div></div><button class="modal-close" id="eusClose">&times;</button></div>
    <div class="modal-body">
      <div class="stat-grid">
        <div class="stat-card"><div class="label">Valid New Records</div><div class="value">${newRows.length}</div></div>
        <div class="stat-card"><div class="label">Existing Score Conflicts</div><div class="value">${conflictRows.length}</div></div>
        <div class="stat-card"><div class="label">Already Imported</div><div class="value">${alreadyPresent.length}</div></div>
        <div class="stat-card"><div class="label">Invalid Records</div><div class="value">${errors.length}</div></div>
        <div class="stat-card"><div class="label">Duplicate Rows</div><div class="value">${duplicates.length}</div></div>
      </div>
      ${App.seTermScoreSlot ? `<div class="empty-note">Accepted scores will also update the ${termScoreSlotLabel(App.seTermScoreSlot)} mark in Class Summary and Report Cards. Use the import button to apply already imported scores to this slot too.</div>` : ''}
      ${alreadyPresent.length ? `<div class="panel-sub">These scores already match the saved records, so they are recognized as a repeated upload and skipped:</div><div class="empty-note" style="max-height:120px;overflow:auto;display:block;line-height:1.7;">${alreadyPresent.slice(0,30).map(r=>`${examEsc(r.studentName)} / ${examEsc(r.subjectLabel)}: ${r.score}`).join('<br>')}${alreadyPresent.length>30?'<br>...':''}</div>` : ''}
      ${errors.length ? `<div class="panel-sub" style="color:var(--bad);font-weight:700;">Skipped: these will NOT be added to Score Entry.</div><div class="empty-note" style="max-height:160px;overflow:auto;display:block;line-height:1.7;">${errors.map(examEsc).join('<br>')}</div>` : ''}
      ${duplicates.length ? `<div class="panel-sub">Duplicate rows are skipped:</div><div class="empty-note" style="max-height:120px;overflow:auto;display:block;line-height:1.7;">${duplicates.map(examEsc).join('<br>')}</div>` : ''}
      ${warnings.length ? `<div class="panel-sub">Enrollment/template warnings:</div><div class="empty-note" style="max-height:120px;overflow:auto;display:block;line-height:1.7;">${warnings.slice(0,30).map(examEsc).join('<br>')}${warnings.length>30?'<br>...':''}</div>` : ''}
      ${!newRows.length && !conflictRows.length && !alreadyPresent.length && !errors.length && !duplicates.length ? `<div class="empty-note">No score values were found to import.</div>` : ''}
      <div class="modal-actions">
        ${conflictRows.length ? `<button class="btn line sm" id="eusReview">Review ${conflictRows.length} conflict(s)</button>` : ''}
        ${canGoEnrollment ? `<button class="btn line sm" id="eusEnrollment">Go to Enrollment</button>` : ''}
        <button class="btn line sm" id="eusCancel">Cancel</button>
        <button class="btn sm" id="eusImport" ${newRows.length || canApplyExistingToTermSlot?'':'disabled'}>${newRows.length ? `Import ${newRows.length} new score(s)` : canApplyExistingToTermSlot ? `Apply existing scores to ${termScoreSlotLabel(App.seTermScoreSlot)}` : 'Import 0 new score(s)'}</button>
      </div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('eusClose').onclick = closeModal;
  document.getElementById('eusCancel').onclick = closeModal;
  document.getElementById('eusImport').onclick = async ()=>{
    if(errors.length && !confirm(`${errors.length} problem row(s) or cell(s) will be skipped:\n\n${errors.slice(0,8).join('\n')}${errors.length>8?'\n…':''}\n\nContinue with the valid scores only?`)) return;
    if(newRows.length){
      await saveExamScoreRows(newRows, exam, scoreBook);
      await logAction(`Imported ${newRows.length} new score(s) for ${exam.name}`);
    }
    if(canApplyExistingToTermSlot){
      await saveExamScoresToTermSlot(alreadyPresent,exam);
      await logAction(`Applied ${alreadyPresent.length} existing ${exam.name} score(s) to ${termScoreSlotLabel(App.seTermScoreSlot)} term marks`);
    }
    closeModal();
    if(conflictRows.length) showExamConflictReview(conflictRows, exam, scoreBook, onDone);
    else { if(onDone) onDone(); alert(newRows.length ? `Imported ${newRows.length} score(s).` : canApplyExistingToTermSlot ? `Applied ${alreadyPresent.length} existing score(s) to the ${termScoreSlotLabel(App.seTermScoreSlot)} term mark.` : alreadyPresent.length ? 'These score values were already imported. No duplicate records were created.' : 'No new scores were imported.'); }
  };
  const reviewBtn = document.getElementById('eusReview');
  if(reviewBtn) reviewBtn.onclick = ()=>showExamConflictReview(conflictRows, exam, scoreBook, onDone);
  const enrollmentBtn = document.getElementById('eusEnrollment');
  if(enrollmentBtn) enrollmentBtn.onclick = ()=>{ closeModal(); App.currentClass = exam.classKey; goPage('enrollment'); };
}

function showExamConflictReview(conflictRows, exam, scoreBook, onDone){
  document.getElementById('modalCard').className = 'modal wide';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Duplicate Score Protection</h3><div class="sub">Choose which uploaded scores should update existing records</div></div><button class="modal-close" id="ecrClose">&times;</button></div>
    <div class="modal-body">
      <div class="empty-note">&#8505;&nbsp; Unchecked rows are skipped. This prevents accidental duplicate score records for the same exam, pupil and subject.</div>
      <div class="table-wrap"><table>
        <thead><tr><th></th><th class="left">Pupil</th><th class="left">Subject</th><th>Existing</th><th>Uploaded</th></tr></thead>
        <tbody>${conflictRows.map((r,i)=>`<tr style="background:#FFF3DA;"><td><input type="checkbox" class="ecrOverwrite" data-i="${i}"></td><td class="left">${examEsc(r.studentName)}</td><td class="left">${examEsc(r.subjectLabel)}</td><td class="num">${r.existing ?? '-'}</td><td class="num" style="font-weight:700;">${r.score}</td></tr>`).join('')}</tbody>
      </table></div>
      <div class="modal-actions">
        <button class="btn line sm" id="ecrSelectAll">Select all</button>
        <button class="btn line sm" id="ecrSkipAll">Finish (skip all)</button>
        <button class="btn sm" id="ecrApply">Update selected</button>
      </div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('ecrClose').onclick = ()=>{ closeModal(); if(onDone) onDone(); };
  document.getElementById('ecrSelectAll').onclick = ()=>document.querySelectorAll('.ecrOverwrite').forEach(cb=>cb.checked=true);
  document.getElementById('ecrSkipAll').onclick = ()=>{ closeModal(); if(onDone) onDone(); alert('Finished. Existing scores were kept for all conflict rows.'); };
  document.getElementById('ecrApply').onclick = async ()=>{
    const selected = Array.from(document.querySelectorAll('.ecrOverwrite:checked')).map(cb=>+cb.dataset.i);
    if(!selected.length){ alert('Tick at least one row to update, or skip all.'); return; }
    await saveExamScoreRows(selected.map(i=>conflictRows[i]), exam, scoreBook);
    await logAction(`Updated ${selected.length} existing score(s) for ${exam.name}`);
    closeModal();
    if(onDone) onDone();
    alert(`Updated ${selected.length} score(s). ${conflictRows.length - selected.length} existing score(s) were kept.`);
  };
}
