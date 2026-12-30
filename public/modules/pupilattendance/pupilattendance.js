/* =====================================================================================
   PUPILS ATTENDANCE — a separate register + dashboard, scoped to the grade(s) the
   signed-in teacher is class teacher for.

   Data: registers are stored in the SAME place the older "Attendance" page uses
   (`attendance:<term>:<class>` → { date: { pupilIndex: 'present'|'absent'|'late' } } and
   `attendanceRegisterMeta`), so Reports, Student History and the old page all stay in
   sync. The only new key is `attendanceNotes:<term>:<class>` → { date: { pupilIndex: reason } }
   which records WHY a pupil was absent (excused / unexcused).

   Who sees what
   - Teacher: only classes where they are the class teacher (Teacher Allocation → class /
     overall teacher) or a section teacher (limited to their own section's pupils).
   - Everyone else with this menu item (Administrator, Head Teacher, …): all grades, with an
     "All Grades" overview plus a tab per grade.
===================================================================================== */
const PA_DIAL_CODE = '260';   // country code used to turn a local number (0977…) into an international one
const PA_LOW_RATE = 85;       // % — below this a pupil is flagged
const PA_MIN_DAYS = 3;        // need at least this many marked days before flagging a low rate
const PA_STREAK = 3;          // consecutive absences that trigger a follow-up flag
const PA_REASONS = { unexcused:'Unexcused', sick:'Excused – Sick', family:'Excused – Family', other:'Excused – Other' };
const PA_DAYS = ['Mon','Tue','Wed','Thu','Fri'];

const PA_ICONS = {
  check:'<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  alert:'<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
  warn:'<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  clock:'<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  userplus:'<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/>',
  trend:'<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
  phone:'<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  chat:'<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
  cal:'<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  users:'<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  doc:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  search:'<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  save:'<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>'
};
function paIcon(name, size){
  return `<svg width="${size||16}" height="${size||16}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PA_ICONS[name]||''}</svg>`;
}

/* ---------------------------------- small helpers ---------------------------------- */
function paNorm(s){ return String(s||'').trim().toLowerCase().replace(/\s+/g,' '); }
function paLocalDate(d){
  d = d || new Date();
  const p = n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
}
function paParse(str){ const [y,m,d] = String(str).split('-').map(Number); return new Date(y, m-1, d); }
function paAddDays(str, n){ const d = paParse(str); d.setDate(d.getDate()+n); return paLocalDate(d); }
/* Monday → Sunday of the week containing `str` */
function paWeekDates(str){
  const d = paParse(str);
  const mon = paAddDays(str, -((d.getDay()+6)%7));
  return [0,1,2,3,4,5,6].map(i=>paAddDays(mon, i));
}
function paLabel(ck){ return String(CLASS_LABEL[ck]||ck).replace(/&mdash;/g,'-').replace(/&middot;/g,'·'); }
function paDial(raw){
  const s = String(raw||'').trim();
  if(!s) return '';
  const plus = s.startsWith('+');
  let d = s.replace(/\D/g,'');
  if(!d) return '';
  if(plus) return d;
  if(d.startsWith('00')) return d.slice(2);
  if(d.startsWith('0')) return PA_DIAL_CODE + d.slice(1);
  if(d.startsWith(PA_DIAL_CODE) && d.length >= 11) return d;
  return d.length <= 9 ? PA_DIAL_CODE + d : d;
}
function paPct(n, den){ return den ? Calc.round1(n/den*100) : 0; }
function paAttended(v){ return v === 'present' || v === 'late'; }
function paHas(rec, idx){ return !!rec && ['present','absent','late'].includes(rec[idx]); }

/* ---------------------------------- who can see which class ---------------------------------- */
async function paMyNames(){
  const names = new Set([paNorm(App.session.name)]);
  try{
    const users = await DB.get('users', {});
    const me = users[App.session.uid];
    const email = paNorm(me && me.email);
    if(email){
      const teachers = await DB.get('teachers', []);
      teachers.forEach(t=>{ if(paNorm(t.email) === email) names.add(paNorm(t.name)); });
    }
  }catch(e){ /* name match alone is fine */ }
  return names;
}
/* → [{ck, sections:null | [normalised section names]}] */
async function paScope(){
  const keys = academicClassKeys();
  if(App.session.role !== 'Teacher') return keys.map(ck=>({ck, sections:null}));
  const names = await paMyNames();
  const [classT, overallT, sectionT] = await Promise.all([
    DB.get('classTeachers', {}), DB.get('overallClassTeachers', {}), DB.get('sectionTeachers', {})
  ]);
  const out = [];
  keys.forEach(ck=>{
    const whole = names.has(paNorm(classT[ck])) || names.has(paNorm(overallT[ck]));
    const secs = Object.entries(sectionT || {})
      .filter(([k, t])=> k.split('::')[0] === ck && names.has(paNorm(t)))
      .map(([k])=> paNorm(k.split('::').slice(1).join('::')));
    if(whole) out.push({ck, sections:null});
    else if(secs.length) out.push({ck, sections:secs});
  });
  return out;
}

/* ---------------------------------- the page ---------------------------------- */
async function renderPupilAttendance(){
  const main = document.getElementById('mainArea');
  if(App.paTrendChart){ try{App.paTrendChart.destroy();}catch(e){} App.paTrendChart=null; }
  if(!App.session || !roleAllows('pupilattendance')){
    main.innerHTML = `<div class="pa"><div class="pa-empty">You do not have permission to access Pupils Attendance.</div></div>`;
    return;
  }
  const termId = App.currentTermId;
  const today = paLocalDate();
  const scope = await paScope();

  if(!scope.length){
    main.innerHTML = `<div class="pa"><div class="pa-top"><div><h1>Pupils Attendance</h1><div class="pa-sub">${examEsc(currentTermName())}</div></div></div>
      <div class="pa-empty">
        <div style="color:var(--pa-blue);margin-bottom:8px;">${paIcon('users',34)}</div>
        <h2>No class assigned to you yet</h2>
        <p>Your pupils' attendance register appears here once an administrator makes you the class teacher of a grade (<b>Teacher Allocation</b>), or the teacher of a section (<b>Settings &rarr; Classes</b>).</p>
        <p>You are signed in as <b>${examEsc(App.session.name)}</b>. The name on the teacher record must match this name &mdash; or the teacher record must carry the same email address as your account.</p>
      </div></div>`;
    return;
  }

  const wide = App.session.role !== 'Teacher';
  const multi = scope.length > 1;
  const views = multi ? ['ALL'].concat(scope.map(s=>s.ck)) : [scope[0].ck];
  if(!views.includes(App.paView)) App.paView = (multi && wide) ? 'ALL' : scope[0].ck;
  const view = App.paView;
  let date = App.paDate || today;
  if(date > today) date = today;
  App.paDate = date;
  App.paFilter = App.paFilter || 'all';
  App.paSearch = App.paSearch || '';

  /* ---- load the data for whatever is on screen ---- */
  const inView = view === 'ALL' ? scope : scope.filter(s=>s.ck === view);
  const bundles = [];
  for(const sc of inView){
    const students = await loadClassData(termId, sc.ck);
    const records = await DB.get(`attendance:${termId}:${sc.ck}`, {});
    const notes = await DB.get(`attendanceNotes:${termId}:${sc.ck}`, {});
    const pupils = [];
    students.forEach((s, idx)=>{
      if(!sc.sections || sc.sections.includes(paNorm(s.section))) pupils.push({s, idx});
    });
    bundles.push({ck:sc.ck, sections:sc.sections, students, records, notes, pupils});
  }
  const paVisibleKeys=bundles.flatMap(b=>b.pupils.map(({idx})=>`${b.ck}|${idx}`));
  if(!Array.isArray(App.paSelectedRows)) App.paSelectedRows=paVisibleKeys.slice();
  App.paSelectedRows=App.paSelectedRows.filter(key=>paVisibleKeys.includes(key));
  const paSelectedSet=new Set(App.paSelectedRows);
  const paSelectedCount=paSelectedSet.size;
  const meta = await DB.get('attendanceRegisterMeta', {});
  const canEdit = roleAllows('pupilattendance') && view !== 'ALL' && date === today;
  const showClassCol = view === 'ALL' || bundles.some(b=>b.pupils.some(p=>p.s.section));
  const single = bundles[0];
  const totalPupils = bundles.reduce((a,b)=>a+b.pupils.length, 0);

  /* ---- working copy used while the teacher is marking ---- */
  const work = {}, workNote = {};
  let dirty = false;
  if(canEdit){
    const saved = single.records[date] || {};
    const savedNotes = single.notes[date] || {};
    single.pupils.forEach(({idx})=>{
      work[idx] = paHas(saved, idx) ? saved[idx] : '';
      if(work[idx] === 'absent') workNote[idx] = savedNotes[idx] || 'unexcused';
    });
  }
  const savedToday = !!(single && single.records[date]);
  const savedMarkCount = single ? single.pupils.filter(({idx})=>paHas(single.records[date],idx)).length : 0;
  const savedPupilCount = single ? single.pupils.length : 0;
  const completeRegisterCount = bundles.filter(b=>b.pupils.length && b.pupils.every(({idx})=>paHas(b.records[date],idx))).length;

  const statusOf = (b, idx)=>{
    if(canEdit) return work[idx];
    const rec = b.records[date];
    return paHas(rec, idx) ? rec[idx] : null;
  };
  const reasonOf = (b, idx)=>{
    if(canEdit) return workNote[idx] || 'unexcused';
    return (b.notes[date] && b.notes[date][idx]) || 'unexcused';
  };

  /* ---- numbers for the day ---- */
  function dayStats(){
    const st = {total:0, present:0, absent:0, late:0, none:0, unexc:0};
    bundles.forEach(b=> b.pupils.forEach(({idx})=>{
      if(!paSelectedSet.has(`${b.ck}|${idx}`)) return;
      st.total++;
      const v = statusOf(b, idx);
      if(v === 'present') st.present++;
      else if(v === 'late'){ st.present++; st.late++; }
      else if(v === 'absent'){ st.absent++; if(reasonOf(b, idx) === 'unexcused') st.unexc++; }
      else st.none++;
    }));
    st.marked = st.present + st.absent;
    st.den = st.marked || st.total;
    return st;
  }

  /* ---- week / term / per-pupil numbers (saved registers only) ---- */
  const week = paWeekDates(date);
  function rateOn(d){
    let marked = 0, att = 0;
    bundles.forEach(b=>{
      const rec = b.records[d]; if(!rec) return;
      b.pupils.forEach(({idx})=>{ if(!paSelectedSet.has(`${b.ck}|${idx}`) || !paHas(rec, idx)) return; marked++; if(paAttended(rec[idx])) att++; });
    });
    return marked ? Calc.round1(att/marked*100) : null;
  }
  const weekRates = week.slice(0,5).map(rateOn);
  let weekAbsent = 0, weekLate = 0, termMarked = 0, termAtt = 0;
  bundles.forEach(b=>{
    Object.keys(b.records).forEach(d=>{
      const rec = b.records[d];
      b.pupils.forEach(({idx})=>{
        if(!paSelectedSet.has(`${b.ck}|${idx}`) || !paHas(rec, idx)) return;
        const v = rec[idx];
        termMarked++; if(paAttended(v)) termAtt++;
        if(week.includes(d)){ if(v === 'absent') weekAbsent++; if(v === 'late') weekLate++; }
      });
    });
  });
  const termRate = termMarked ? Calc.round1(termAtt/termMarked*100) : null;
  const since = paAddDays(date, -30);
  let newEnrol = 0;
  bundles.forEach(b=> b.pupils.forEach(({s,idx})=>{ if(paSelectedSet.has(`${b.ck}|${idx}`) && s.joinedDate && s.joinedDate >= since && s.joinedDate <= date) newEnrol++; }));

  function pupilTerm(b, idx){
    let marked = 0, att = 0, streak = 0;
    Object.keys(b.records).sort().forEach(d=>{
      const rec = b.records[d]; if(!paHas(rec, idx)) return;
      marked++;
      if(paAttended(rec[idx])){ att++; streak = 0; } else if(rec[idx] === 'absent') streak++;
    });
    return {marked, att, rate: marked ? Calc.round1(att/marked*100) : null, streak};
  }
  const lowList = [], streakList = [];
  bundles.forEach(b=> b.pupils.forEach(({s, idx})=>{
    if(!paSelectedSet.has(`${b.ck}|${idx}`)) return;
    const t = pupilTerm(b, idx);
    const row = {b, s, idx, t};
    if(t.marked >= PA_MIN_DAYS && t.rate < PA_LOW_RATE) lowList.push(row);
    if(t.streak >= PA_STREAK) streakList.push(row);
  }));
  lowList.sort((a,b)=>a.t.rate - b.t.rate);
  streakList.sort((a,b)=>b.t.streak - a.t.streak);

  /* ---- classes with no register on this date (All Grades view) ---- */
  const missing = bundles.filter(b=> b.pupils.length && !b.records[date]);

  /* ---- recent activity: latest saved registers in view ---- */
  const activity = [];
  Object.keys(meta).forEach(k=>{
    const [tid, ck, d] = k.split('::');
    if(tid !== termId) return;
    const b = bundles.find(x=>x.ck === ck); if(!b) return;
    const rec = b.records[d]; if(!rec) return;
    let absent = 0, late = 0, n = 0;
    b.pupils.forEach(({idx})=>{ if(!paHas(rec, idx)) return; n++; if(rec[idx] === 'absent') absent++; if(rec[idx] === 'late') late++; });
    activity.push({ck, d, by:meta[k].createdBy, at:meta[k].createdAt || d, absent, late, n});
  });
  activity.sort((a,b)=> String(b.at).localeCompare(String(a.at)));
  const recent = activity.slice(0, 3);

  /* ---------------------------------- markup ---------------------------------- */
  const longDate = paParse(date).toLocaleDateString('en-GB', {weekday:'long', day:'2-digit', month:'long', year:'numeric'});
  const secNote = (single && single.sections) ? ' &middot; your section only' : '';
  const subtitle = view === 'ALL'
    ? `${wide ? 'Whole school' : 'All my grades'} &middot; ${bundles.length} classes &middot; ${totalPupils} pupils &middot; ${examEsc(currentTermName())}`
    : `${examEsc(paLabel(view))}${secNote} &middot; ${totalPupils} pupils &middot; ${examEsc(currentTermName())}`;

  function statusBadge(){
    if(view === 'ALL'){
      return `<span class="pa-badge ${completeRegisterCount < bundles.length ? 'amber' : 'green'}" id="paStateBadge">${completeRegisterCount} of ${bundles.length} registers complete</span>`;
    }
    if(canEdit){
      if(dirty) return `<span class="pa-badge amber" id="paStateBadge">Unsaved changes</span>`;
      return savedToday ? `<span class="pa-badge ${savedMarkCount>=savedPupilCount?'green':'amber'}" id="paStateBadge">${savedMarkCount>=savedPupilCount ? `${paIcon('check',12)} Register saved` : `Saved · ${savedMarkCount} of ${savedPupilCount} marked`}</span>`
                        : `<span class="pa-badge amber" id="paStateBadge">Not saved yet</span>`;
    }
    return single.records[date] ? `<span class="pa-badge grey" id="paStateBadge">${savedMarkCount>=savedPupilCount?'Complete':'Incomplete'} register &middot; read-only (${savedMarkCount}/${savedPupilCount})</span>`
                                : `<span class="pa-badge grey" id="paStateBadge">No register for this date</span>`;
  }

  const tabsHtml = views.length > 1 ? `<div class="pa-tabs">${views.map(v=>`
    <button class="pa-tab ${v===view?'active':''}" data-pa-view="${examEsc(v)}">${v==='ALL' ? (wide?'All Grades':'All My Grades') : examEsc(paLabel(v))}</button>`).join('')}</div>` : '';

  const flash = App.paFlash ? `<div class="pa-flash">${paIcon('check',16)} ${examEsc(App.paFlash)}</div>` : '';
  App.paFlash = '';

  const readonlyNote = (view !== 'ALL' && date !== today)
    ? `<div class="pa-note">${paIcon('alert',16)} Viewing the saved register for <b>&nbsp;${examEsc(fmtDate(date))}</b>. Attendance can only be marked or changed for today (${examEsc(fmtDate(today))}); other dates are for review only.</div>` : '';

  const s0 = dayStats();
  const kpi = (id, label, icon, tone, val, pill)=>`
    <div class="pa-kpi"><div class="k-label"><span class="k-ic ${tone}">${paIcon(icon,13)}</span>${label}</div>
      <div class="k-val" id="${id}">${val}</div>${pill}</div>`;

  main.innerHTML = `<div class="pa">
    ${flash}
    <div class="pa-top">
      <div><h1>Pupils Attendance</h1><div class="pa-sub">${subtitle}</div></div>
      <div class="pa-top-actions">
        ${roleAllows('attendance') ? `<button class="pa-btn" id="paHistoryShortcut">Register History</button>` : ''}
        <label class="pa-date" title="Pick a date to review a saved register">${paIcon('cal',16)}<input type="date" id="paDate" value="${date}" max="${today}"></label>
        ${canEdit ? `<button class="pa-btn primary" id="paSaveBtn">${paIcon('save',15)} Save register</button>` : ''}
      </div>
    </div>
    <div class="pa-dateline"><span>${examEsc(longDate)}</span>${statusBadge()}</div>
    ${tabsHtml}${readonlyNote}
    <div class="pa-grid">

      <section class="pa-card pa-overview"><h2>${date===today?"Today's":examEsc(fmtDate(date))} Attendance Overview</h2>
        <div class="pa-kpis">
          <div class="pa-kpi"><div class="k-label"><span class="k-ic" style="background:var(--pa-blue-soft);color:var(--pa-blue);">${paIcon('users',13)}</span>Total Pupils</div>
            <div class="k-val" id="kTotal">${s0.total}</div>
            <div class="k-foot" id="kTotalFoot">${s0.none ? `${s0.none} not marked` : (view==='ALL' ? `${bundles.length} classes` : 'On the register')}</div></div>
          ${kpi('kPresent','Present','check','green', s0.present, `<span class="pa-pill green" id="kPresentPct">${paPct(s0.present, s0.den)}%</span>`)}
          ${kpi('kAbsent','Absent','alert','red', s0.absent, `<span class="pa-pill red" id="kAbsentPct">${paPct(s0.absent, s0.den)}%</span>`)}
          ${kpi('kLate','Late','clock','amber', s0.late, `<span class="pa-pill amber" id="kLatePct">${paPct(s0.late, s0.den)}%</span>`)}
        </div>
      </section>

      <section class="pa-card pa-quick"><h2>Quick Stats</h2>
        <div class="pa-qs">
          <div class="pa-qs-item"><span class="pa-qs-ic blue">${paIcon('userplus',18)}</span><div><div class="pa-qs-l" title="Pupils who joined in the last 30 days">New Enrollments</div><div class="pa-qs-v">${newEnrol}</div></div></div>
          <div class="pa-qs-item"><span class="pa-qs-ic green">${paIcon('trend',18)}</span><div><div class="pa-qs-l">Term Attendance</div><div class="pa-qs-v">${termRate===null?'—':termRate+'%'}</div></div></div>
          <div class="pa-qs-item"><span class="pa-qs-ic red">${paIcon('alert',18)}</span><div><div class="pa-qs-l">Absences This Week</div><div class="pa-qs-v">${weekAbsent}</div></div></div>
          <div class="pa-qs-item"><span class="pa-qs-ic amber">${paIcon('clock',18)}</span><div><div class="pa-qs-l">Late This Week</div><div class="pa-qs-v">${weekLate}</div></div></div>
        </div>
      </section>

      <section class="pa-card pa-trend"><h2>Attendance Trends (Weekly)</h2>
        <div class="pa-card-sub">${examEsc(fmtDate(week[0]))} &ndash; ${examEsc(fmtDate(week[4]))} &middot; saved registers only</div>
        <div class="pa-chart">${paSelectedCount ? '<canvas id="paTrend"></canvas>' : ''}</div>
        ${!paSelectedCount || weekRates.every(r=>r===null) ? `<div class="pa-chart-empty">${paSelectedCount ? 'No saved register marks for selected pupils this week yet.' : 'Select at least one pupil to view attendance trends.'}</div>` : ''}
      </section>

      <section class="pa-card pa-table-card"><h2>${view==='ALL' ? 'Pupil Attendance Table' : 'Pupil Attendance Register'}</h2>
        <div class="pa-card-sub">${view==='ALL' ? 'Status from each class\'s saved register' : (canEdit ? 'Mark each pupil, then press <b>Save register</b>' : 'Saved register')} &middot; ${examEsc(fmtDate(date))}</div>
        <div class="pa-tools">
          <label class="pa-search">${paIcon('search',14)}<input type="text" id="paSearch" placeholder="Search name or ID" value="${examEsc(App.paSearch)}"></label>
          <div class="pa-chips" id="paChips"></div>
          <div class="grow">
            ${canEdit ? `<button class="pa-btn sm" id="paAllPresent">Mark all present</button>` : ''}
            <button class="pa-btn sm" id="paSelectAll">Select all shown</button>
            <button class="pa-btn sm" id="paDeselectAll">Deselect shown</button>
            <button class="pa-btn sm" id="paClearSelection">Clear selection</button>
            <button class="pa-btn sm" id="paPrint">Print</button>
            <button class="pa-btn sm" id="paXlsx">Excel</button>
            <button class="pa-btn sm" id="paPdf">PDF</button>
          </div>
        </div>
        <div class="pa-tablewrap"><table class="pa-table" id="paTable">
          <thead><tr><th class="sn-th">SN</th><th>Select</th><th>Pupil ID</th><th>Name</th>${showClassCol?'<th>Grade/Class</th>':''}<th>Status</th><th>Contact Parent</th></tr></thead>
          <tbody id="paBody"></tbody></table></div>
        <div class="pa-limit" id="paLimit"></div>
      </section>

      <section class="pa-card pa-alerts"><h2>Alerts &amp; Actions</h2><div class="pa-alert-list" id="paAlerts"></div></section>

      <section class="pa-card pa-activity"><h2>Recent Activity</h2>
        ${recent.length ? `<div class="pa-act">${recent.map(a=>{
          const t = new Date(a.at); const isToday = paLocalDate(t) === today && !isNaN(t);
          const when = isNaN(t) ? fmtDate(a.d) : (isToday ? t.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}) : t.toLocaleDateString('en-GB',{day:'2-digit',month:'short'}));
          const tone = a.absent ? 'amber' : '';
          return `<div class="pa-act-item"><span class="a-ic ${tone}">${paIcon(a.absent?'warn':'check',15)}</span>
            <div class="a-b"><div class="a-t">${examEsc(paLabel(a.ck))} register saved</div>
            <div class="a-s">${examEsc(fmtDate(a.d))} &middot; ${a.absent} absent &middot; ${a.late} late${a.by?` &middot; ${examEsc(a.by)}`:''}</div></div>
            <div class="a-time">${when}</div></div>`; }).join('')}</div>`
          : `<div class="pa-empty-act">No registers saved yet &mdash; registers you save will show up here.</div>`}
      </section>
    </div>
  </div>`;

  /* ---------------------------------- trend chart ---------------------------------- */
  if(window.Chart && paSelectedCount && weekRates.some(r=>r!==null)){
    const paCss = getComputedStyle(document.querySelector('.pa'));
    const mute = paCss.getPropertyValue('--pa-mute').trim() || '#6A7790';
    const navy = paCss.getPropertyValue('--pa-navy').trim() || '#0F2A5C';
    const grid = paCss.getPropertyValue('--pa-line').trim() || '#E2E8F2';
    const barLabels = { id:'paBarLabels', afterDatasetsDraw(chart){
      const ctx = chart.ctx; const ds = chart.data.datasets[0];
      chart.getDatasetMeta(0).data.forEach((bar, i)=>{
        if(ds.data[i] === null || ds.data[i] === undefined) return;
        ctx.save(); ctx.fillStyle = navy; ctx.font = '700 11px Inter, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(ds.data[i] + '%', bar.x, bar.y - 6); ctx.restore();
      });
    }};
    App.paTrendChart = new Chart(document.getElementById('paTrend'), {
      type:'bar',
      data:{ labels: week.slice(0,5).map((d,i)=>[PA_DAYS[i], weekRates[i]===null ? '—' : weekRates[i]+'%']),
        datasets:[{ data:weekRates, borderRadius:6, barPercentage:.62,
          backgroundColor: week.slice(0,5).map(d=> d===date ? '#1E3A8A' : '#3B6FD4') }]},
      options:{ responsive:true, maintainAspectRatio:false, layout:{padding:{top:20}},
        plugins:{legend:{display:false}, tooltip:{callbacks:{label:c=>`${c.raw}% attendance`}}},
        scales:{ y:{min:0, max:100, ticks:{stepSize:25, color:mute, font:{size:10}}, grid:{color:grid}},
                 x:{ticks:{color:mute, font:{size:10.5}}, grid:{display:false}} } },
      plugins:[barLabels]
    });
  }

  /* ---------------------------------- table ---------------------------------- */
  const body = document.getElementById('paBody');
  const rowKey = (b, idx)=> `${b.ck}|${idx}`;

  function contactHtml(s, urgent){
    const dial = paDial(s.guardianPhone);
    const who = s.guardianName ? examEsc(s.guardianName) : 'parent/guardian';
    if(!dial) return `<div class="pa-contact"><span class="pa-ic off" title="No guardian phone on record">${paIcon('phone',13)}</span><span class="pa-ic off" title="No guardian phone on record">${paIcon('chat',13)}</span></div>`;
    return `<div class="pa-contact">
      <a class="pa-ic ${urgent?'urgent':''}" href="tel:+${dial}" title="Call ${who} (${examEsc(s.guardianPhone)})">${paIcon('phone',13)}</a>
      <a class="pa-ic wa" href="https://wa.me/${dial}" target="_blank" rel="noopener" title="WhatsApp ${who}">${paIcon('chat',13)}</a></div>`;
  }
  function statusCellHtml(b, idx){
    const v = statusOf(b, idx);
    if(canEdit){
      const seg = ['present','absent','late'].map(k=>`<button type="button" class="${k} ${v===k?'on':''}" data-st="${k}" aria-pressed="${v===k}">${k[0].toUpperCase()+k.slice(1)}</button>`).join('');
      let extra = '';
      if(v === 'absent'){
        const r = reasonOf(b, idx);
        extra = `<select class="pa-reason ${r==='unexcused'?'un':''}" data-reason="1" aria-label="Absence reason">${Object.keys(PA_REASONS).map(k=>`<option value="${k}" ${r===k?'selected':''}>${PA_REASONS[k]}</option>`).join('')}</select>`;
      }
      return `<div class="pa-seg">${seg}</div>${extra}`;
    }
    if(v === null || v === undefined) return `<span class="pa-st none">Not marked</span>`;
    const label = v === 'present' ? 'Present' : v === 'late' ? 'Late' : 'Absent';
    const why = v === 'absent' ? `<span class="pa-reason-txt">${PA_REASONS[reasonOf(b, idx)] || 'Unexcused'}</span>` : '';
    return `<span class="pa-st ${v}">${label}</span>${why}`;
  }
  function matchesFilter(b, idx, s){
    const v = statusOf(b, idx);
    const f = App.paFilter;
    if(f === 'present' && !(v === 'present' || v === 'late')) return false;
    if(f === 'absent' && v !== 'absent') return false;
    if(f === 'late' && v !== 'late') return false;
    if(f === 'unexcused' && !(v === 'absent' && reasonOf(b, idx) === 'unexcused')) return false;
    const q = paNorm(App.paSearch);
    if(q && !(paNorm(s.name).includes(q) || paNorm(s.admNo).includes(q))) return false;
    return true;
  }
  const ROW_LIMIT = 200;
  function renderBody(){
    const rows = [];
    let shown = 0, matched = 0, serial = 0;
    bundles.forEach(b=> b.pupils.forEach(({s, idx})=>{
      serial++;
      if(!matchesFilter(b, idx, s)) return;
      matched++;
      if(shown >= ROW_LIMIT) return;
      shown++;
      const v = statusOf(b, idx);
      const urgent = v === 'absent' && reasonOf(b, idx) === 'unexcused';
      const cls = view === 'ALL' ? examEsc(paLabel(b.ck)) + (s.section ? ` · ${examEsc(s.section)}` : '') : (s.section ? `Section ${examEsc(s.section)}` : '—');
      rows.push(`<tr data-key="${rowKey(b, idx)}" data-ck="${examEsc(b.ck)}" data-idx="${idx}">
        <td class="sn-cell">${serial}</td><td><input type="checkbox" data-pa-select="${rowKey(b,idx)}" ${paSelectedSet.has(rowKey(b,idx))?'checked':''} aria-label="Select ${examEsc(s.name)}"></td>
        <td class="id">${examEsc(s.admNo || '—')}</td><td class="nm">${examEsc(s.name)}</td>${showClassCol ? `<td class="cls">${cls}</td>` : ''}
        <td class="st">${statusCellHtml(b, idx)}</td><td>${contactHtml(s, urgent)}</td></tr>`);
    }));
    body.innerHTML = rows.join('') || `<tr><td colspan="${showClassCol?7:6}" class="empty">${totalPupils ? 'No pupils match this filter.' : 'No pupils enrolled in this class yet.'}</td></tr>`;
    document.getElementById('paLimit').textContent = matched > shown ? `Showing the first ${shown} of ${matched} pupils — search, filter, or pick a grade to narrow it down.` : '';
  }
  function renderChips(){
    const st = dayStats();
    const defs = [['all','All',st.total],['present','Present',st.present],['absent','Absent',st.absent],['late','Late',st.late],['unexcused','Unexcused',st.unexc]];
    document.getElementById('paChips').innerHTML = defs.map(([k,l,n])=>`<button class="pa-chip ${App.paFilter===k?'active':''}" data-pa-filter="${k}">${l} ${n}</button>`).join('');
  }

  /* ---------------------------------- alerts ---------------------------------- */
  function renderAlerts(){
    const st = dayStats();
    const items = [];
    items.push({tone: st.unexc ? 'red' : '', icon:'alert', t:`${st.unexc} Unexcused Absence${st.unexc===1?'':'s'}`, l:'Review', act:'unexcused'});
    items.push({tone: lowList.length ? 'amber' : '', icon:'trend', t:`${lowList.length} Pupil${lowList.length===1?'':'s'} below ${PA_LOW_RATE}%`, l:'View list', act:'low'});
    items.push({tone: streakList.length ? 'red' : '', icon:'warn', t:`${streakList.length} absent ${PA_STREAK}+ days in a row`, l:'Follow up', act:'streak'});
    if(view === 'ALL'){
      items.push({tone: missing.length ? 'blue' : 'green', icon:'doc', t: missing.length ? `${missing.length} Register${missing.length===1?'':'s'} Not Taken` : 'All Registers Taken', l: missing.length ? 'See classes' : '', act:'missing'});
    } else if(canEdit){
      const saved = savedToday && !dirty;
      items.push({tone: saved ? 'green' : 'blue', icon:'doc', t: saved ? "Today's Register Saved" : "Today's Register Not Saved", l: saved ? 'Print' : 'Save now', act: saved ? 'print' : 'save'});
    } else {
      items.push({tone:'blue', icon:'doc', t: single.records[date] ? 'Register Saved' : 'No Register This Date', l: single.records[date] ? 'Export' : '', act:'xlsx'});
    }
    document.getElementById('paAlerts').innerHTML = items.map(a=>`
      <div class="pa-alert ${a.tone}"><span class="a-ic">${paIcon(a.icon,14)}</span>
        <div><div class="a-t">${a.t}</div>${a.l ? `<button class="a-l" data-pa-alert="${a.act}">${a.l}</button>` : ''}</div></div>`).join('');
  }

  /* ---------------------------------- live updates while marking ---------------------------------- */
  function live(){
    const st = dayStats();
    const set = (id, v)=>{ const el = document.getElementById(id); if(el) el.textContent = v; };
    set('kTotal', st.total); set('kPresent', st.present); set('kAbsent', st.absent); set('kLate', st.late);
    set('kPresentPct', paPct(st.present, st.den)+'%'); set('kAbsentPct', paPct(st.absent, st.den)+'%'); set('kLatePct', paPct(st.late, st.den)+'%');
    const badge = document.getElementById('paStateBadge');
    if(badge && canEdit){
      badge.className = 'pa-badge ' + (dirty ? 'amber' : (savedToday ? 'green' : 'amber'));
      badge.innerHTML = dirty ? 'Unsaved changes' : (savedToday ? paIcon('check',12)+' Register saved' : 'Not saved yet');
    }
    renderChips(); renderAlerts();
  }

  /* ---------------------------------- export / print ---------------------------------- */
  function exportRows(){
    const rows = [];
    let serial = 0;
    bundles.forEach(b=> b.pupils.forEach(({s, idx})=>{
      serial++;
      if(!paSelectedSet.has(rowKey(b,idx)) || !matchesFilter(b,idx,s)) return;
      const v = statusOf(b, idx);
      rows.push([serial,s.admNo||'', s.name, paLabel(b.ck) + (s.section ? ` ${s.section}` : ''),
        v ? v[0].toUpperCase()+v.slice(1) : 'Not marked',
        v === 'absent' ? (PA_REASONS[reasonOf(b, idx)] || 'Unexcused') : '',
        s.guardianName||'', s.guardianPhone||'']);
    }));
    return rows;
  }
  const exportHeaders = ['SN','Pupil ID','Name','Grade/Class','Status','Absence type','Guardian','Guardian phone'];
  const exportName = `Pupils_Attendance_${(view==='ALL'?'All_Grades':paLabel(view)).replace(/[^A-Za-z0-9]+/g,'_')}_${date}`;
  const exportTitle = `Pupils Attendance - ${view==='ALL' ? (wide?'All Grades':'All My Grades') : paLabel(view)} - ${date}`;
  function doPrint(){
    const rows = exportRows();
    if(!rows.length){ alert('Select at least one pupil that matches the active filters before printing.'); return; }
    const html = `<h1>${examEsc(exportTitle)}</h1><div class="meta">${examEsc(currentTermName())}</div>
      <table><thead><tr>${exportHeaders.map(h=>`<th>${h}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${examEsc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    Export.printSection(html, 'Pupils Attendance');
  }

  /* ---------------------------------- modal lists ---------------------------------- */
  function openList(title, sub, headers, rows){
    document.getElementById('modalCard').innerHTML = `
      <div class="modal-head"><div><h3>${title}</h3><div class="sub">${sub}</div></div><button class="modal-close" id="paModalClose">&#10005;</button></div>
      <div class="modal-body">${rows.length ? `<div class="table-wrap"><table class="pa-mtable"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<div class="empty-note">Nothing to show.</div>`}</div>`;
    document.getElementById('modalBackdrop').classList.add('open');
    document.getElementById('paModalClose').onclick = closeModal;
  }
  async function classTeacherName(ck){
    const [c, o] = await Promise.all([DB.get('classTeachers', {}), DB.get('overallClassTeachers', {})]);
    return c[ck] || o[ck] || '—';
  }

  /* ---------------------------------- save ---------------------------------- */
  async function save(){
    if(!canEdit || !roleAllows('pupilattendance')) return;
    const rec = Object.assign({}, single.records[date] || {});
    const dayNotes = Object.assign({}, single.notes[date] || {});
    single.pupils.forEach(({idx})=>{
      if(['present','absent','late'].includes(work[idx])) rec[idx] = work[idx]; else delete rec[idx];
      if(work[idx] === 'absent') dayNotes[idx] = workNote[idx] || 'unexcused'; else delete dayNotes[idx];
    });
    if(single.records[date] && JSON.stringify(single.records[date]) !== JSON.stringify(rec) && !confirm('A register already exists for this date. Save these corrections to the existing register?')) return;
    const existingRegister = Object.prototype.hasOwnProperty.call(single.records,date);
    single.records[date] = rec;
    await DB.set(`attendance:${termId}:${single.ck}`, single.records);
    const allNotes = single.notes;
    if(Object.keys(dayNotes).length) allNotes[date] = dayNotes; else delete allNotes[date];
    await DB.set(`attendanceNotes:${termId}:${single.ck}`, allNotes);
    const markedCount=single.pupils.filter(({idx})=>['present','absent','late'].includes(rec[idx])).length;
    const metaKey = `${termId}::${single.ck}::${date}`;
    meta[metaKey] = updateAttendanceRegisterMeta(meta[metaKey], {actorName:App.session.name,actorUid:App.session.uid,markedCount,totalCount:single.pupils.length});
    await DB.set('attendanceRegisterMeta', meta);
    try{ await recordAttendanceNotificationEvents({termId,classKey:single.ck,date,students:single.students,record:rec,indices:single.pupils.map(p=>p.idx)}); }
    catch(err){ console.warn('[Pupils Attendance] Parent notification history was not updated:',err); }
    await logAction(`${existingRegister?'Updated':'Saved'} pupils attendance register for ${paLabel(single.ck)} on ${date}`);
    App.paFlash = `Register ${existingRegister?'updated':'saved'} for ${paLabel(single.ck)} — ${fmtDate(date)}.`;
    renderPupilAttendance();
  }
  const confirmLeave = ()=> !dirty || confirm('You have unsaved attendance changes. Leave without saving?');

  /* ---------------------------------- wiring ---------------------------------- */
  renderBody(); renderChips(); renderAlerts();
  const historyShortcut=document.getElementById('paHistoryShortcut');
  if(historyShortcut) historyShortcut.onclick=()=>goPage('attendance').then(()=>document.getElementById('attHistory')?.scrollIntoView({behavior:'smooth',block:'start'}));
  const updateSelection=(keys)=>{ App.paSelectedRows=[...new Set(keys)]; renderPupilAttendance(); };
  document.getElementById('paSelectAll').onclick=()=>{
    const visible=Array.from(body.querySelectorAll('tr[data-key]')).map(row=>row.dataset.key);
    updateSelection([...App.paSelectedRows,...visible]);
  };
  document.getElementById('paDeselectAll').onclick=()=>{
    const visible=new Set(Array.from(body.querySelectorAll('tr[data-key]')).map(row=>row.dataset.key));
    updateSelection(App.paSelectedRows.filter(key=>!visible.has(key)));
  };
  document.getElementById('paClearSelection').onclick=()=>updateSelection([]);
  body.addEventListener('change',e=>{
    const input=e.target.closest('[data-pa-select]'); if(!input) return;
    const next=new Set(App.paSelectedRows);
    if(input.checked) next.add(input.dataset.paSelect); else next.delete(input.dataset.paSelect);
    updateSelection([...next]);
  });

  document.querySelectorAll('[data-pa-view]').forEach(btn=> btn.onclick = ()=>{
    if(!confirmLeave()) return;
    App.paView = btn.dataset.paView; App.paFilter = 'all'; App.paSearch = ''; App.paSelectedRows = null; renderPupilAttendance();
  });
  optionalChangeTarget('paDate').onchange = (e)=>{
    if(!confirmLeave()){ e.target.value = date; return; }
    App.paDate = e.target.value || today; App.paFilter = 'all'; renderPupilAttendance();
  };
  document.getElementById('paChips').onclick = (e)=>{
    const b = e.target.closest('[data-pa-filter]'); if(!b) return;
    App.paFilter = b.dataset.paFilter; renderChips(); renderBody();
  };
  document.getElementById('paSearch').oninput = (e)=>{ App.paSearch = e.target.value; renderBody(); };

  if(canEdit){
    body.addEventListener('click', (e)=>{
      const btn = e.target.closest('.pa-seg button'); if(!btn) return;
      const tr = btn.closest('tr'); const idx = Number(tr.dataset.idx);
      work[idx] = btn.dataset.st;
      if(work[idx] === 'absent') workNote[idx] = workNote[idx] || 'unexcused'; else delete workNote[idx];
      dirty = true;
      tr.querySelector('td.st').innerHTML = statusCellHtml(single, idx);
      live();
    });
    body.addEventListener('change', (e)=>{
      const sel = e.target.closest('[data-reason]'); if(!sel) return;
      const idx = Number(sel.closest('tr').dataset.idx);
      workNote[idx] = sel.value; dirty = true;
      sel.classList.toggle('un', sel.value === 'unexcused');
      const urgent = sel.value === 'unexcused';
      const ic = sel.closest('tr').querySelector('a.pa-ic:not(.wa)'); if(ic) ic.classList.toggle('urgent', urgent);
      live();
    });
    document.getElementById('paAllPresent').onclick = ()=>{
      single.pupils.forEach(({idx})=>{ work[idx] = 'present'; delete workNote[idx]; });
      dirty = true; renderBody(); live();
    };
    document.getElementById('paSaveBtn').onclick = save;
  }

  document.getElementById('paPrint').onclick = doPrint;
  document.getElementById('paXlsx').onclick = ()=>{ const rows=exportRows(); if(!rows.length){ alert('Select at least one pupil that matches the active filters before exporting.'); return; } Export.toExcel(exportHeaders, rows, exportName, 'Pupils Attendance'); };
  document.getElementById('paPdf').onclick = ()=>{ const rows=exportRows(); if(!rows.length){ alert('Select at least one pupil that matches the active filters before exporting.'); return; } Export.toPDF(exportTitle, exportHeaders, rows, exportName); };

  document.getElementById('paAlerts').onclick = async (e)=>{
    const b = e.target.closest('[data-pa-alert]'); if(!b) return;
    const act = b.dataset.paAlert;
    if(act === 'unexcused'){
      App.paFilter = 'unexcused'; renderChips(); renderBody();
      document.getElementById('paTable').scrollIntoView({behavior:'smooth', block:'start'});
    } else if(act === 'low'){
      openList('Pupils below ' + PA_LOW_RATE + '% attendance', `Term to date &middot; at least ${PA_MIN_DAYS} marked days &middot; ${lowList.length} pupil${lowList.length===1?'':'s'}`,
        ['Pupil','Class','Attendance','Days marked','Guardian phone'],
        lowList.map(r=>[examEsc(r.s.name), examEsc(paLabel(r.b.ck)), r.t.rate+'%', r.t.marked, examEsc(r.s.guardianPhone||'—')]));
    } else if(act === 'streak'){
      openList(`Absent ${PA_STREAK}+ days in a row`, `Most recent consecutive absences &middot; ${streakList.length} pupil${streakList.length===1?'':'s'}`,
        ['Pupil','Class','Days in a row','Guardian','Guardian phone'],
        streakList.map(r=>[examEsc(r.s.name), examEsc(paLabel(r.b.ck)), r.t.streak, examEsc(r.s.guardianName||'—'), examEsc(r.s.guardianPhone||'—')]));
    } else if(act === 'missing'){
      const rows = [];
      for(const m of missing) rows.push([examEsc(paLabel(m.ck)), m.pupils.length, examEsc(await classTeacherName(m.ck))]);
      openList(`Registers not taken — ${examEsc(fmtDate(date))}`, `${missing.length} class${missing.length===1?'':'es'}`, ['Class','Pupils','Class teacher'], rows);
    } else if(act === 'save'){ save();
    } else if(act === 'print'){ doPrint();
    } else if(act === 'xlsx'){ Export.toExcel(exportHeaders, exportRows(), exportName, 'Pupils Attendance'); }
  };
}
