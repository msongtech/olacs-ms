/* =====================================================================================
   HELPERS
===================================================================================== */
function currentTermName(){ const t = App.terms.find(t=>t.id===App.currentTermId); return t? t.name : ''; }
function subjectsFor(ck){ return CLASS_SUBJECTS[ck] || DEFAULT_CLASS_SUBJECTS[ck] || []; }
function examEsc(s){
  return String(s ?? '').replace(/[&<>"']/g, ch=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
}
function computeStudent(student, subjects, ck){
  const maxScore = Calc.maxScoreFor(ck);
  const group = Calc.groupFor(ck);
  const bestSixMode = BEST_SIX_CLASSES.has(ck);
  const subjRaw = subjects.map(code=>{
    const sc = (student.scores && student.scores[code]) || {};
    return Calc.subjectAverage(sc.cat1, sc.cat2);
  });
  const subjPct = subjRaw.map(r=> Calc.toPct(r, maxScore));

  let overall, tot, marksObtained, marksPossible, bestSix=null;
  if(bestSixMode){
    // Grade 5-7 (and Grade 7 Exams sittings): Best Six is the ONLY basis for totals, percentage, grade and position.
    bestSix = Calc.bestSix(subjRaw, maxScore);
    overall = bestSix.pct;
    marksObtained = bestSix.rawTotal;
    marksPossible = bestSix.maxRaw;
    tot = marksObtained;
  } else {
    overall = Calc.overallAverage(subjPct);
    tot = Calc.total(subjPct);
    const scoredSubjects = subjRaw.filter(v=>typeof v==='number').length;
    marksObtained = scoredSubjects ? Calc.round1(subjRaw.filter(v=>typeof v==='number').reduce((a,b)=>a+b,0)) : null;
    marksPossible = scoredSubjects * maxScore;
  }
  const g = Calc.grade(overall, group);
  return { subjRaw, subjPct, overall, total: tot, grade:g, maxScore, group, marksObtained, marksPossible, bestSixMode, bestSix };
}
function matchesSearch(student){
  if(!App.search) return true;
  const q = App.search.toLowerCase();
  return (student.name||'').toLowerCase().includes(q) || (student.admNo||'').toLowerCase().includes(q);
}
function escAttr(s){ return (s||'').replace(/"/g,'&quot;'); }
// Some module views omit controls that other views render. Let their change
// handlers be wired safely without failing the entire module render.
function optionalChangeTarget(id){
  const element = document.getElementById(id);
  return { set onchange(handler){ if(element) element.onchange = handler; } };
}
async function syncTeacherAccountsToRoster(options){
  options = options || {};
  const [teacherRecords, userRecords] = await Promise.all([DB.get('teachers', []), DB.get('users', {})]);
  const teachers = Array.isArray(teacherRecords) ? teacherRecords : [];
  const users = userRecords && !Array.isArray(userRecords) && typeof userRecords==='object' ? userRecords : {};
  let teachersChanged = false, usersChanged = false;
  Object.entries(users).forEach(([uid,user])=>{
    if(!user || user.role!=='Teacher' || ['Pending Approval','Suspended'].includes(user.status)) return;
    if(options.uid && options.uid!==uid) return;
    const force = options.force===true;
    if(user.teacherRosterSynced && !force) return;
    const email = String(user.email || '').trim();
    const normalizedEmail = email.toLowerCase();
    let teacher = teachers.find(record=>record && record.userUid===uid);
    if(!teacher && normalizedEmail) teacher = teachers.find(record=>record && String(record.email || '').trim().toLowerCase()===normalizedEmail);
    if(teacher){
      if(!teacher.userUid){ teacher.userUid=uid; teachersChanged=true; }
      if(!teacher.username && user.username){ teacher.username=user.username; teachersChanged=true; }
      if(!teacher.name && (user.name || user.username)){ teacher.name=user.name || user.username; teachersChanged=true; }
      if(!teacher.email && email){ teacher.email=email; teachersChanged=true; }
      if(!teacher.nrc && user.nrc){ teacher.nrc=user.nrc; teachersChanged=true; }
      if(!teacher.dob && user.dob){ teacher.dob=user.dob; teachersChanged=true; }
    } else {
      teachers.push({
        userUid:uid,
        username:user.username || '',
        name:user.name || user.username || 'Teacher',
        teacherId:'',
        nrc:user.nrc || '',
        dob:user.dob || '',
        gender:'',
        phone:user.phone || '',
        email,
        qualifications:[],
        status:'Active',
        photo:user.photo || ''
      });
      teachersChanged=true;
    }
    if(!user.teacherRosterSynced){ user.teacherRosterSynced=true; usersChanged=true; }
  });
  if(teachersChanged) await DB.set('teachers', teachers);
  if(usersChanged) await DB.set('users', users);
  return teachers;
}
function groupChips(activeKey, opts){
  const hideExam = opts && opts.hideExam;
  const groups = Object.entries(SCHOOL_SECTIONS)
    .map(([key, l])=>({l, keys: CLASS_ORDER.filter(ck=>schoolSectionOf(ck)===key)}))
    .filter(g=>g.keys.length);
  const mockLbl = 'Grade 7 Exams';
  if(!hideExam) groups.push({l:mockLbl, keys:MOCK_ORDER});
  return groups.map(g=>`
    <div class="chip-group-label">${g.l}</div>
    ${g.keys.map(k=>`<div class="class-chip ${k===activeKey?'active':''}" data-class="${k}"><span>${CLASS_LABEL[k]}</span></div>`).join('')}
  `).join('');
}
function wireClassChips(cb){
  document.querySelectorAll('.class-chip[data-class]').forEach(el=> el.addEventListener('click', ()=>{ App.currentClass = el.dataset.class; cb(); }));
}

function closeModal(){ document.getElementById('modalBackdrop').classList.remove('open'); }
document.getElementById('modalBackdrop').addEventListener('click', e=>{ if(e.target.id==='modalBackdrop') closeModal(); });

const _rerenderInputStates = new Map();
// Repaint a result area without interrupting the search input or caret position.
function rerenderPreservingInput(input, rerender, selector){
  if(!input) return Promise.resolve();
  const wasFocused = document.activeElement === input;
  const key = selector || input.id || input;
  let state = _rerenderInputStates.get(key);
  if(!state){ state={pending:0, focusRequested:false, start:0, end:0}; _rerenderInputStates.set(key,state); }
  if(wasFocused){
    state.focusRequested = true;
    state.start = input.selectionStart;
    state.end = input.selectionEnd;
  }
  state.pending++;
  const result = rerender();
  return Promise.resolve(result).then(()=>{
    state.pending--;
    if(!state.focusRequested) return;
    const next = selector ? document.querySelector(selector) : (input.id ? document.getElementById(input.id) : null);
    const active = document.activeElement;
    if(active && active!==document.body && active!==input && active!==next){
      state.focusRequested = false;
      return;
    }
    if(next){
      next.focus();
      try{ next.setSelectionRange(state.start, state.end); }catch(e){}
    }
    if(state.pending===0) state.focusRequested = false;
  },error=>{
    state.pending--;
    throw error;
  });
}

/* Standardized short-date display across the system (dates are still STORED as
   YYYY-MM-DD for <input type="date"> and sorting — this only affects what's shown). */
function fmtDate(d){
  if(!d) return '—';
  const dt = new Date(d + (typeof d==='string' && d.length===10 ? 'T00:00:00' : ''));
  if(isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString('en-GB', {day:'2-digit', month:'short', year:'numeric'});
}
function fmtDateTime(d){
  if(!d) return '—';
  const dt = new Date(d);
  if(isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString('en-GB', {day:'2-digit', month:'short', year:'numeric'}) + ', ' +
    dt.toLocaleTimeString('en-GB', {hour:'2-digit', minute:'2-digit'});
}

/* Date-only handling for pupil dates. Dates are normalized to YYYY-MM-DD so the
   browser, database, age calculation and exports all use the same calendar day. */
function schoolDateParts(value){
  let year, month, day;
  if(value instanceof Date){
    if(isNaN(value.getTime())) return null;
    year=value.getFullYear(); month=value.getMonth()+1; day=value.getDate();
  } else if(typeof value==='number' && Number.isFinite(value)){
    // XLSX date cells are commonly returned as Excel's day serial number.
    if(value<1 || value>2958465) return null;
    const date=new Date(Date.UTC(1899,11,30)+Math.floor(value)*86400000);
    year=date.getUTCFullYear(); month=date.getUTCMonth()+1; day=date.getUTCDate();
  } else {
    const text=String(value ?? '').trim();
    if(!text) return null;
    let match=text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|T)/);
    if(match){ year=+match[1]; month=+match[2]; day=+match[3]; }
    else {
      match=text.match(/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/);
      if(match){ year=+match[1]; month=+match[2]; day=+match[3]; }
      else {
        // Legacy human-entered values are interpreted as en-GB day/month/year.
        match=text.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
        if(!match) return null;
        day=+match[1]; month=+match[2]; year=+match[3];
      }
    }
  }
  const leap=year%4===0 && (year%100!==0 || year%400===0);
  const monthDays=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
  if(!Number.isInteger(year) || year<1 || year>9999 || !Number.isInteger(month) || month<1 || month>12 || !Number.isInteger(day) || day<1 || day>monthDays[month-1]) return null;
  return {year,month,day};
}
function normalizeSchoolDate(value){
  const parts=schoolDateParts(value);
  return parts ? `${String(parts.year).padStart(4,'0')}-${String(parts.month).padStart(2,'0')}-${String(parts.day).padStart(2,'0')}` : '';
}
function formatSchoolDate(value){
  if(!value) return '—';
  const iso=normalizeSchoolDate(value);
  if(!iso) return '—';
  const [year,month,day]=iso.split('-').map(Number);
  return new Date(year,month-1,day).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
}
function validatePupilDob(value, today){
  if(value===null || value===undefined || String(value).trim()==='') return {ok:true,value:''};
  const iso=normalizeSchoolDate(value);
  if(!iso) return {ok:false,value:'',error:'Enter a valid date of birth.'};
  const todayIso=normalizeSchoolDate(today===undefined ? new Date() : today);
  if(todayIso && iso>todayIso) return {ok:false,value:'',error:'Date of birth cannot be in the future.'};
  return {ok:true,value:iso};
}
function ageFromDob(dob, asOf){
  const birth=schoolDateParts(dob), today=schoolDateParts(asOf===undefined ? new Date() : asOf);
  if(!birth || !today) return null;
  if(birth.year>today.year || (birth.year===today.year && (birth.month>today.month || (birth.month===today.month && birth.day>today.day)))) return null;
  let age=today.year-birth.year;
  if(today.month<birth.month || (today.month===birth.month && today.day<birth.day)) age--;
  return age>=0 ? age : null;
}

/* Subject "type" (core / optional) — configured per subject code in Settings → Subjects.
   Defaults to core unless explicitly marked optional. */
function subjectType(code){
  return (SETTINGS && SETTINGS.subjectTypes && SETTINGS.subjectTypes[code]) || 'core';
}
function isOptionalSubject(code){ return subjectType(code) === 'optional'; }
function coreSubjectsFor(ck){ return subjectsFor(ck).filter(su=> !isOptionalSubject(su)); }
function optionalSubjectsFor(ck){ return subjectsFor(ck).filter(su=> isOptionalSubject(su)); }

/* Per-pupil subject list: every core subject for the class, plus only the optional
   subjects THIS pupil was opted into at enrollment. Used wherever a single pupil's
   result is computed (Report Cards, Rankings, Student History). Class-wide grid views
   (Class Summary, Score Entry) still show every class subject as a column since they
   cover many pupils at once, but a cell for a subject a pupil didn't opt into shows
   "N/A" rather than being left as a blank unscored cell. */
function subjectsForStudent(student, ck){
  const core = coreSubjectsFor(ck);
  const optIn = (student && Array.isArray(student.optionalSubjects)) ? student.optionalSubjects : [];
  const opt = optionalSubjectsFor(ck).filter(su=> optIn.includes(su));
  return subjectsFor(ck).filter(su=> core.includes(su) || opt.includes(su));
}
function studentTakesSubject(student, ck, su){
  if(!isOptionalSubject(su)) return true;
  return !!(student && Array.isArray(student.optionalSubjects) && student.optionalSubjects.includes(su));
}

/* =====================================================================================
   PARENTS RECORDS SYNC — whenever guardian/parent info is entered or edited in
   Enrollment, this keeps a separate parents registry (keyed by phone number where
   available, else by name) up to date automatically. One parent can be linked to
   multiple pupils; nothing is duplicated, and the registry stays editable on its own.
===================================================================================== */
function parentDedupeKey(name, phone){
  const p = (phone||'').replace(/\D/g,'');
  if(p) return 'ph:'+p;
  return 'nm:'+(name||'').trim().toLowerCase();
}
async function syncParentRecord(student, ck){
  const name = (student.guardianName||'').trim();
  const phone = (student.guardianPhone||'').trim();
  const address = (student.guardianAddress||'').trim();
  if(!name && !phone) return;
  const parents = await DB.get('parentsRegistry', {});
  const key = parentDedupeKey(name, phone);
  const existing = parents[key] || { id: key, name:'', phone:'', address:'', relationship:'Guardian', linkedPupils: [] };
  existing.name = name || existing.name;
  existing.phone = phone || existing.phone;
  existing.address = address || existing.address;
  existing.linkedPupils = existing.linkedPupils || [];
  const linkEntry = { studentId: student.id, pupilName: student.name, admNo: student.admNo||'', className: ck, termId: App.currentTermId };
  const linkIdx = existing.linkedPupils.findIndex(l=> l.studentId===student.id);
  if(linkIdx>-1) existing.linkedPupils[linkIdx] = linkEntry; else existing.linkedPupils.push(linkEntry);
  parents[key] = existing;
  await DB.set('parentsRegistry', parents);
}
