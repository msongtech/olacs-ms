/* =====================================================================================
   ACADEMIC LIFECYCLE HELPERS
   Shared relationships for Academic Year -> Term -> Class -> Section -> Enrollment
   -> Exams -> Scores -> Reports -> School Intelligence.
===================================================================================== */
const SMS_APP_VERSION = 'Prototype 2.1';
const SMS_SCHEMA_VERSION = 'academic-lifecycle-v1';

const EXAM_TYPES = ['Test','Homework','CAT','Mid-Term','End of Term','Promotion Exam','Assignment','Practical','Assessment','Other'];
const EXAM_STATUSES = ['Draft','Active','Locked','Archived'];

function safeKey(s){
  return String(s || '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}
function classLabel(ck){
  return (CLASS_LABEL[ck] || ck || '').replace(/&mdash;/g, '-').replace(/&middot;/g, '-');
}
function activeAcademicYear(){
  const years = (SETTINGS && Array.isArray(SETTINGS.academicYears)) ? SETTINGS.academicYears : [];
  return years.find(y=>y.status === 'active') || years[0] || {id:'ay_'+((SETTINGS && SETTINGS.academicYear) || new Date().getFullYear()), name:(SETTINGS && SETTINGS.academicYear) || String(new Date().getFullYear()), status:'active'};
}
function academicYearById(id){
  const years = (SETTINGS && Array.isArray(SETTINGS.academicYears)) ? SETTINGS.academicYears : [];
  return years.find(y=>y.id === id) || activeAcademicYear();
}
function termById(termId){
  return (App.terms || []).find(t=>t.id === termId) || null;
}
function termAcademicYearId(term){
  if(!term) return activeAcademicYear().id;
  if(term.academicYearId) return term.academicYearId;
  const years = (SETTINGS && Array.isArray(SETTINGS.academicYears)) ? SETTINGS.academicYears : [];
  const fromName = years.find(y=> term.name && term.name.includes(y.name));
  return (fromName || activeAcademicYear()).id;
}
function termAcademicYearName(term){
  const year = academicYearById(termAcademicYearId(term));
  return year ? year.name : ((SETTINGS && SETTINGS.academicYear) || '');
}
function termDisplayName(termId){
  const t = termById(termId);
  return t ? t.name : (termId || '');
}
function hydrateCustomClasses(){
  if(!SETTINGS) return;
  (SETTINGS.customClasses || []).forEach(cc=>{
    if(!cc || !cc.key) return;
    if(!CLASS_LABEL[cc.key]) CLASS_LABEL[cc.key] = cc.label || cc.key;
    if(!CLASS_ORDER.includes(cc.key)) CLASS_ORDER.push(cc.key);
    if(!ALL_CLASS_ORDER.includes(cc.key)) ALL_CLASS_ORDER.push(cc.key);
    if(!DEFAULT_CLASS_SUBJECTS[cc.key]) DEFAULT_CLASS_SUBJECTS[cc.key] = [];
    if(!CLASS_SUBJECTS[cc.key]) CLASS_SUBJECTS[cc.key] = [];
  });
}
function academicClassKeys(opts){
  opts = opts || {};
  hydrateCustomClasses();
  const archived = (SETTINGS && SETTINGS.archivedClasses) || [];
  const seen = new Set();
  const keys = [];
  CLASS_ORDER.forEach(ck=>{
    if(MOCK_ORDER.includes(ck)) return;
    if(!opts.includeArchived && archived.includes(ck)) return;
    if(!seen.has(ck)){ seen.add(ck); keys.push(ck); }
  });
  return keys;
}
function sectionIdFor(ck, name){
  return 'sec_' + safeKey(ck) + '_' + safeKey(name || 'SECTION');
}
function normalizeSectionName(name){
  return String(name || '').trim().toUpperCase();
}
function normalizeSectionRecord(ck, record){
  if(typeof record === 'string') record = {name:record};
  record = record || {};
  const name = normalizeSectionName(record.name);
  return {
    id: record.id || sectionIdFor(ck, name),
    name,
    status: record.status || 'active',
    teacher: record.teacher || ''
  };
}
function normalizeAcademicLifecycleSettings(){
  if(!SETTINGS) return;
  SETTINGS.appVersion = SETTINGS.appVersion || SMS_APP_VERSION;
  SETTINGS.schemaVersion = SETTINGS.schemaVersion || SMS_SCHEMA_VERSION;
  SETTINGS.academicYears = SETTINGS.academicYears && SETTINGS.academicYears.length ? SETTINGS.academicYears : [{id:'ay_'+(SETTINGS.academicYear || '2026'), name:SETTINGS.academicYear || '2026', status:'active'}];
  SETTINGS.classSections = SETTINGS.classSections || {};
  SETTINGS.classLabels = SETTINGS.classLabels || {};
  Object.entries(SETTINGS.classLabels).forEach(([ck, label])=>{ if(label) CLASS_LABEL[ck] = label; });
  hydrateCustomClasses();
  const legacySections = Array.isArray(SETTINGS.sections) ? SETTINGS.sections : [];
  academicClassKeys({includeArchived:true}).forEach(ck=>{
    const source = SETTINGS.classSections[ck] && SETTINGS.classSections[ck].length ? SETTINGS.classSections[ck] : legacySections;
    const seen = new Set();
    SETTINGS.classSections[ck] = (source || []).map(sec=>normalizeSectionRecord(ck, sec)).filter(sec=>{
      if(!sec.name) return false;
      const key = sec.name.toUpperCase();
      if(seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  });
}
function sectionsForClass(ck, opts){
  opts = opts || {};
  normalizeAcademicLifecycleSettings();
  const sections = ((SETTINGS.classSections && SETTINGS.classSections[ck]) || []).map(sec=>normalizeSectionRecord(ck, sec));
  return opts.includeInactive ? sections : sections.filter(sec=>sec.status !== 'inactive');
}
function sectionOptionsHtml(ck, selected, opts){
  const sections = sectionsForClass(ck, opts);
  return `<option value="" ${!selected?'selected':''}>-</option>` + sections.map(sec=>`<option value="${escAttr(sec.name)}" ${selected===sec.name?'selected':''}>${sec.name}${sec.status==='inactive'?' (inactive)':''}</option>`).join('');
}
function canManageAcademicConfig(){
  return App.session && ['Developer','Super Administrator','Administrator'].includes(App.session.role);
}
function canManageExams(){
  return App.session && ['Developer','Super Administrator','Administrator','Head Teacher'].includes(App.session.role);
}
function hasWideAcademicAccess(){
  return App.session && ['Developer','Super Administrator','Administrator','Head Teacher'].includes(App.session.role);
}
async function assignedClassesForCurrentTeacher(){
  if(!App.session || App.session.role !== 'Teacher') return [];
  const name = App.session.name;
  const classTeachers = await DB.get('classTeachers', {});
  const overallTeachers = await DB.get('overallClassTeachers', {});
  const subjectAllocations = await DB.get('subjectAllocations', {});
  const sectionTeachers = await DB.get('sectionTeachers', {});
  const set = new Set();
  Object.entries(classTeachers || {}).forEach(([ck, teacher])=>{ if(teacher === name) set.add(ck); });
  Object.entries(overallTeachers || {}).forEach(([ck, teacher])=>{ if(teacher === name) set.add(ck); });
  Object.entries(sectionTeachers || {}).forEach(([key, teacher])=>{ if(teacher === name) set.add(key.split('::')[0]); });
  Object.entries(subjectAllocations || {}).forEach(([key, teacher])=>{ if(teacher === name) set.add(key.split('::')[0]); });
  return Array.from(set).filter(ck=>academicClassKeys({includeArchived:true}).includes(ck));
}
async function userCanSeeClass(ck){
  if(hasWideAcademicAccess()) return true;
  if(!App.session) return false;
  if(App.session.role === 'Teacher'){
    const assigned = await assignedClassesForCurrentTeacher();
    return assigned.includes(ck);
  }
  return roleAllows('examinations') || roleAllows('scoreentry');
}
async function visibleClassKeysForSession(){
  const keys = academicClassKeys();
  if(hasWideAcademicAccess()) return keys;
  if(App.session && App.session.role === 'Teacher'){
    const assigned = await assignedClassesForCurrentTeacher();
    return keys.filter(ck=>assigned.includes(ck));
  }
  return keys;
}
function gradingGroupOptionsHtml(selected){
  const groups = (SETTINGS && SETTINGS.gradingGroups) || DEFAULT_GRADING_GROUPS;
  return Object.keys(groups).map(k=>`<option value="${k}" ${selected===k?'selected':''}>${groups[k].label || k} (max ${groups[k].maxScore || 100})</option>`).join('');
}
function gradingGroupForExam(exam){
  return (exam && exam.gradingGroup) || Calc.groupFor(exam && exam.classKey, exam && exam.termId);
}
function maxScoreForExam(exam){
  if(exam && Number(exam.maxScore) > 0) return Number(exam.maxScore);
  const group = ((SETTINGS && SETTINGS.gradingGroups) || DEFAULT_GRADING_GROUPS)[gradingGroupForExam(exam)] || DEFAULT_GRADING_GROUPS.lower;
  return group.maxScore || 100;
}
function passMarkForExam(exam){
  const group = ((SETTINGS && SETTINGS.gradingGroups) || DEFAULT_GRADING_GROUPS)[gradingGroupForExam(exam)] || DEFAULT_GRADING_GROUPS.lower;
  return Number(exam && exam.passMark) || group.passMark || 40;
}
function normalizeExam(exam){
  exam = exam || {};
  const now = Date.now();
  const termId = exam.termId || App.currentTermId;
  const term = termById(termId);
  let classKey = exam.classKey || 'GRADE 1';
  if(MOCK_ORDER.includes(classKey)) classKey = 'GRADE 7';
  const gradingGroup = exam.gradingGroup || Calc.groupFor(classKey);
  const group = ((SETTINGS && SETTINGS.gradingGroups) || DEFAULT_GRADING_GROUPS)[gradingGroup] || DEFAULT_GRADING_GROUPS.lower;
  const type = EXAM_TYPES.includes(exam.type) ? exam.type : (exam.type || 'Test');
  return {
    ...exam,
    id: exam.id || ('exam_' + now + '_' + Math.random().toString(36).slice(2,7)),
    name: exam.name || exam.examName || type,
    type,
    academicYearId: exam.academicYearId || termAcademicYearId(term),
    academicYear: exam.academicYear || termAcademicYearName(term),
    termId,
    classKey,
    gradingGroup,
    maxScore: Number(exam.maxScore) || group.maxScore || 100,
    passMark: Number(exam.passMark) || group.passMark || 40,
    status: exam.status || 'Active',
    description: exam.description || '',
    date: exam.date || exam.examDate || '',
    createdAt: exam.createdAt || now,
    createdBy: exam.createdBy || (App.session && App.session.uid) || ''
  };
}
function normalizeExamsList(exams){
  return (Array.isArray(exams) ? exams : []).map(normalizeExam);
}
async function loadExams(){
  const exams = normalizeExamsList(await DB.get('examinations', []));
  return exams;
}
async function saveExams(exams){
  await DB.set('examinations', normalizeExamsList(exams));
}
async function visibleExamsForSession(exams){
  exams = normalizeExamsList(exams || await loadExams());
  if(hasWideAcademicAccess()) return exams;
  const visibleClasses = await visibleClassKeysForSession();
  return exams.filter(ex=>visibleClasses.includes(ex.classKey));
}
function examScoresKey(examId){
  return `examScores:${examId}`;
}
function pupilScoreId(student){
  return String((student && (student.id || student.admNo || safeKey(student.name))) || '').trim();
}
async function loadExamScores(examId){
  return await DB.get(examScoresKey(examId), {});
}
async function saveExamScores(examId, scores){
  await DB.set(examScoresKey(examId), scores || {});
}
function scoreValueFromBook(scoreBook, pupilId, subject){
  const rec = scoreBook && scoreBook[pupilId] && scoreBook[pupilId][subject];
  if(rec && typeof rec === 'object') return rec.score;
  return rec;
}
function setScoreValueInBook(scoreBook, pupilId, subject, value){
  scoreBook[pupilId] = scoreBook[pupilId] || {};
  if(value === '' || value === null || value === undefined || isNaN(Number(value))){
    delete scoreBook[pupilId][subject];
    if(!Object.keys(scoreBook[pupilId]).length) delete scoreBook[pupilId];
    return;
  }
  scoreBook[pupilId][subject] = {
    score: Calc.round1(Number(value)),
    updatedAt: new Date().toISOString(),
    updatedBy: (App.session && App.session.uid) || ''
  };
}
function computeExamStudent(student, subjects, ck, exam, scoreBook){
  const maxScore = maxScoreForExam(exam);
  const group = gradingGroupForExam(exam);
  const bestSixMode = group === 'upper';
  const scoreId = pupilScoreId(student);
  const subjRaw = subjects.map(su=>{
    const v = scoreValueFromBook(scoreBook, scoreId, su);
    return typeof v === 'number' ? v : (v === '' || v === null || v === undefined || isNaN(Number(v)) ? null : Number(v));
  });
  const subjPct = subjRaw.map(r=>Calc.toPct(r, maxScore));
  let overall = null, total = null, marksObtained = null, marksPossible = null, bestSix = null;
  if(bestSixMode){
    bestSix = Calc.bestSix(subjRaw, maxScore);
    overall = bestSix.pct;
    total = bestSix.rawTotal;
    marksObtained = bestSix.rawTotal;
    marksPossible = bestSix.rawTotal === null ? null : bestSix.maxRaw;
  } else {
    overall = Calc.overallAverage(subjPct);
    total = Calc.total(subjPct);
    const scored = subjRaw.filter(v=>typeof v === 'number');
    marksObtained = scored.length ? Calc.round1(scored.reduce((a,b)=>a+b,0)) : null;
    marksPossible = scored.length ? scored.length * maxScore : null;
  }
  const grade = Calc.grade(overall, group);
  return {subjRaw, subjPct, overall, total, grade, maxScore, group, marksObtained, marksPossible, bestSixMode, bestSix};
}
function examReportTitle(exam){
  return `${exam.name || 'Examination'} Report Card`;
}
function cloneEnrollmentForNewTerm(student){
  const copy = JSON.parse(JSON.stringify(student || {}));
  copy.id = student.id || copy.id || uid();
  copy.scores = {};
  copy.teacherComment = '';
  copy.headComment = '';
  copy.attendance = '';
  copy.conduct = '';
  copy.homework = '';
  copy.behaviour = '';
  copy.carriedForwardAt = new Date().toISOString();
  return copy;
}
async function carryForwardTermEnrollments(sourceTermId, destTermId){
  let copied = 0, skipped = 0;
  for(const ck of academicClassKeys({includeArchived:true})){
    const source = await loadClassData(sourceTermId, ck);
    if(!source.length) continue;
    const dest = await loadClassData(destTermId, ck);
    const existing = new Set(dest.map(s=>(s.id || s.admNo || s.name || '').toString().toUpperCase()));
    source.forEach(s=>{
      const key = (s.id || s.admNo || s.name || '').toString().toUpperCase();
      if(existing.has(key)){ skipped++; return; }
      dest.push(cloneEnrollmentForNewTerm(s));
      existing.add(key);
      copied++;
    });
    App.data[destTermId] = App.data[destTermId] || {};
    App.data[destTermId][ck] = dest;
    await DB.set(`students:${destTermId}:${ck}`, dest);
  }
  return {copied, skipped};
}
async function createAcademicTerm(name, academicYearId){
  const year = academicYearById(academicYearId || activeAcademicYear().id);
  const t = { id:'term_'+Date.now(), name:name.trim(), academicYearId:year.id, academicYear:year.name, createdAt:Date.now(), archived:false };
  const previous = (App.terms || []).filter(term=>termAcademicYearId(term) === year.id).sort((a,b)=>(a.createdAt||0)-(b.createdAt||0)).pop();
  App.terms.push(t);
  App.currentTermId = t.id;
  await DB.set('db:meta', {terms:App.terms, currentTermId:App.currentTermId});
  const result = previous ? await carryForwardTermEnrollments(previous.id, t.id) : {copied:0, skipped:0};
  await logAction(`Created new term: ${t.name}; carried forward ${result.copied} enrollment record(s)`);
  return {term:t, previous, ...result};
}
function jsonDownload(obj, filename){
  const blob = new Blob([JSON.stringify(obj, null, 2)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href), 1000);
}
function backupMetadata(type, academicYearId, termId){
  const year = academicYearById(academicYearId || activeAcademicYear().id);
  const term = termById(termId);
  return {
    backupId: 'backup_' + Date.now() + '_' + Math.random().toString(36).slice(2,7),
    backupType: type,
    systemName: (SETTINGS && SETTINGS.schoolName) || 'School Management System',
    backupDate: new Date().toISOString(),
    academicYear: year ? year.name : '',
    academicYearId: year ? year.id : '',
    term: term ? term.name : '',
    termId: term ? term.id : '',
    applicationVersion: SMS_APP_VERSION,
    databaseSchemaVersion: SMS_SCHEMA_VERSION
  };
}
async function buildBackupPayload(type, academicYearId, termId){
  const selectedTerms = type === 'full'
    ? App.terms.slice()
    : type === 'year'
      ? App.terms.filter(t=>termAcademicYearId(t) === academicYearId)
      : App.terms.filter(t=>t.id === termId);
  const payload = {
    metadata: backupMetadata(type, academicYearId, termId),
    data: {
      meta: {terms:selectedTerms, currentTermId:App.currentTermId},
      settings: SETTINGS,
      classSubjects: CLASS_SUBJECTS,
      teachers: await DB.get('teachers', []),
      users: await DB.get('users', {}),
      guardians: await DB.get('guardians', {}),
      parentsRegistry: await DB.get('parentsRegistry', {}),
      subjectAllocations: await DB.get('subjectAllocations', {}),
      classTeachers: await DB.get('classTeachers', {}),
      overallClassTeachers: await DB.get('overallClassTeachers', {}),
      sectionTeachers: await DB.get('sectionTeachers', {}),
      examinations: [],
      examScores: {},
      students: {},
      attendance: {},
      reports: await DB.get('reports', []),
      logs: type === 'full' ? await DB.get('logs', []) : []
    }
  };
  const termIds = new Set(selectedTerms.map(t=>t.id));
  const exams = normalizeExamsList(await DB.get('examinations', []));
  payload.data.examinations = type === 'full' ? exams : exams.filter(ex=>termIds.has(ex.termId));
  for(const ex of payload.data.examinations) payload.data.examScores[ex.id] = await loadExamScores(ex.id);
  for(const t of selectedTerms){
    payload.data.students[t.id] = {};
    payload.data.attendance[t.id] = {};
    for(const ck of academicClassKeys({includeArchived:true})){
      payload.data.students[t.id][ck] = await loadClassData(t.id, ck);
      payload.data.attendance[t.id][ck] = await DB.get(`attendance:${t.id}:${ck}`, {});
    }
  }
  return payload;
}
async function buildMigrationBackup(){
  const payload = await buildBackupPayload('full');
  if(!DB.store || typeof DB.store !== 'object'){
    throw new Error('School data is not loaded. Open the system and try again.');
  }
  const entries = JSON.parse(JSON.stringify(DB.store));
  delete entries.session;
  return Object.assign({}, payload.data, {
    migrationExport: {version: 1, exportedAt: new Date().toISOString()},
    databaseEntries: entries
  });
}
function backupFilename(type, academicYearId, termId){
  const bits = ['school_backup', type];
  const year = academicYearById(academicYearId || activeAcademicYear().id);
  if(year && type !== 'full') bits.push(safeKey(year.name).toLowerCase());
  const term = termById(termId);
  if(term && type === 'term') bits.push(safeKey(term.name).toLowerCase());
  bits.push(new Date().toISOString().slice(0,10));
  return bits.join('_') + '.json';
}
