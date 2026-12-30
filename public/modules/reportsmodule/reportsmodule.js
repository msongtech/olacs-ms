function reportTablePage(main, {stateKey, title, subtitle, columns, rows, headActionsHtml, printLogo, printGroupKey}){
  App.reportState = App.reportState || {};
  const st = App.reportState[stateKey] = App.reportState[stateKey] || {q:'', sortCol: columns[0].key, sortDir:1, page:1, pageSize:15};
  function filteredSorted(){
    let out = rows;
    if(st.q){ const q = st.q.toLowerCase(); out = out.filter(r=> columns.some(c=> String(r[c.key]??'').toLowerCase().includes(q))); }
    out = out.slice().sort((a,b)=>{
      const va=a[st.sortCol], vb=b[st.sortCol];
      if(va===undefined||va===null||va==='') return (vb===undefined||vb===null||vb==='')?0:1;
      if(vb===undefined||vb===null||vb==='') return -1;
      if(typeof va==='number'&&typeof vb==='number') return (va-vb)*st.sortDir;
      return String(va).localeCompare(String(vb))*st.sortDir;
    });
    return out;
  }
  function paint(){
    const all = filteredSorted();
    const totalPages = Math.max(1, Math.ceil(all.length/st.pageSize));
    st.page = Math.min(Math.max(1,st.page), totalPages);
    const pageRows = all.slice((st.page-1)*st.pageSize, st.page*st.pageSize);
    main.innerHTML = `
      <div class="page-head"><div><h1>${title}</h1><div class="meta">${subtitle||''}</div></div>
        <div class="head-actions">${headActionsHtml||''}</div></div>
      <div class="panel">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px;">
          <input type="text" id="repQ" placeholder="Search…" value="${escAttr(st.q)}" style="padding:7px 10px;border:1px solid var(--line);border-radius:8px;font-size:12.5px;min-width:200px;">
          <span style="font-size:11.5px;color:var(--ink-soft);">${all.length} record(s)</span>
          <select id="repPageSize" style="padding:6px 8px;border:1px solid var(--line);border-radius:7px;font-size:11.5px;">
            ${[10,20,50].map(n=>`<option value="${n}" ${st.pageSize===n?'selected':''}>${n} / page</option>`).join('')}
          </select>
          <div style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn line sm" id="repExcel">Export Excel</button>
            <button class="btn line sm" id="repPdf">Export PDF</button>
            <button class="btn line sm" id="repPreview">Print Preview</button>
            <button class="btn gold sm" id="repPrint">Print</button>
          </div>
        </div>
        <div class="table-wrap"><table>
          <thead><tr>${columns.map(c=>`<th class="${c.left?'left':''}" data-sortcol="${c.key}" style="cursor:pointer;user-select:none;">${c.label}${st.sortCol===c.key?(st.sortDir===1?' &#9650;':' &#9660;'):''}</th>`).join('')}</tr></thead>
          <tbody>${pageRows.length? pageRows.map(r=>`<tr>${columns.map(c=>`<td class="${c.left?'left':'num'}">${r[c.key]??'—'}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${columns.length}" style="text-align:center;padding:20px;color:var(--ink-soft);">No records found.</td></tr>`}</tbody>
        </table></div>
        <div style="display:flex;justify-content:center;align-items:center;gap:12px;margin-top:12px;font-size:12px;">
          <button class="btn line sm" id="repPrev" ${st.page<=1?'disabled':''}>&larr; Prev</button>
          <span>Page ${st.page} of ${totalPages}</span>
          <button class="btn line sm" id="repNext" ${st.page>=totalPages?'disabled':''}>Next &rarr;</button>
        </div>
      </div>
      <div id="repPreviewArea"></div>
    `;
    document.getElementById('repQ').oninput = (e)=>{
      const input = e.target;
      const value = input.value;
      rerenderPreservingInput(input, ()=>{ st.q = value; st.page = 1; paint(); }, '#repQ');
    };
    optionalChangeTarget('repPageSize').onchange = (e)=>{ st.pageSize = +e.target.value; st.page = 1; paint(); };
    main.querySelectorAll('[data-sortcol]').forEach(th=> th.onclick = ()=>{
      const k = th.dataset.sortcol; if(st.sortCol===k) st.sortDir *= -1; else { st.sortCol = k; st.sortDir = 1; } paint();
    });
    document.getElementById('repPrev').onclick = ()=>{ st.page = Math.max(1, st.page-1); paint(); };
    document.getElementById('repNext').onclick = ()=>{ st.page = Math.min(totalPages, st.page+1); paint(); };
    document.getElementById('repExcel').onclick = ()=> Export.toExcel(columns.map(c=>c.label), all.map(r=>columns.map(c=>r[c.key]??'')), title.replace(/\s+/g,'_'), title.slice(0,28));
    document.getElementById('repPdf').onclick = ()=> Export.toPDF(title, columns.map(c=>c.label), all.map(r=>columns.map(c=>r[c.key]??'')), title.replace(/\s+/g,'_'));
    const logoHtml = ()=>{
      if(!printLogo) return '';
      const logo = SETTINGS.logoDataUrl ? `<img src="${SETTINGS.logoDataUrl}" style="height:52px;width:52px;object-fit:contain;">` : '';
      const contactBits = [SETTINGS.address, SETTINGS.phone, SETTINGS.email].filter(Boolean).join(' &middot; ');
      return `<div style="display:flex;align-items:center;gap:12px;margin-bottom:10px;border-bottom:2px solid #6E1F2B;padding-bottom:8px;">
        ${logo}<div><div style="font-size:16px;font-weight:700;">${SETTINGS.schoolName}</div><div style="font-size:10px;color:#444;">${contactBits}</div></div>
      </div>`;
    };
    const oneTableHtml = (rowset)=> `<table><thead><tr>${columns.map(c=>`<th class="${c.left?'left':''}">${c.label}</th>`).join('')}</tr></thead>
      <tbody>${rowset.map(r=>`<tr>${columns.map(c=>`<td class="${c.left?'left':''}">${r[c.key]??'—'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const tableHtml = ()=>{
      const head = `${logoHtml()}<h1>${title}</h1><div class="meta">${SETTINGS.schoolName} &middot; ${currentTermName()}</div>`;
      if(printGroupKey){
        const groups = {};
        all.forEach(r=>{ const g = r[printGroupKey] || '—'; (groups[g]=groups[g]||[]).push(r); });
        const body = Object.keys(groups).map(g=> `<h2 style="font-size:12.5px;margin:14px 0 4px;">${g}</h2>${oneTableHtml(groups[g])}`).join('');
        return head + body;
      }
      return head + oneTableHtml(all);
    };
    document.getElementById('repPrint').onclick = ()=> Export.printSection(tableHtml(), title, columns.length>6?'landscape':'portrait', printLogo?'14mm':'8mm');
    document.getElementById('repPreview').onclick = ()=>{
      const area = document.getElementById('repPreviewArea');
      area.innerHTML = area.innerHTML ? '' : `<div class="panel"><h2>Print preview</h2><div class="table-wrap">${tableHtml()}</div></div>`;
      if(area.innerHTML && area.scrollIntoView) area.scrollIntoView({behavior:'smooth'});
    };
  }
  paint();
}

async function renderReportEnrolledPupils(){
  const main = document.getElementById('mainArea');
  const rows = [];
  for(const ck of ALL_CLASS_ORDER){
    if(MOCK_ORDER.includes(ck)) continue;
    const students = await loadClassData(App.currentTermId, ck);
    students.forEach(s=> rows.push({
      sn: rows.length+1, admNo: s.admNo||'', name: s.name, gender: s.gender==='M'?'Male':s.gender==='F'?'Female':'—',
      dob: formatSchoolDate(s.dob), age: ageFromDob(s.dob) ?? '—', parent: s.guardianName||'—', className: CLASS_LABEL[ck].replace(/&mdash;/g,'-'),
      status: 'Enrolled', enrolled: formatSchoolDate(s.joinedDate), contact: s.guardianPhone||'—'
    }));
  }
  reportTablePage(main, {
    stateKey:'rep_enrolled', title:'Enrolled Pupils', subtitle:`${rows.length} pupils enrolled &middot; ${currentTermName()}`,
    columns:[
      {key:'sn', label:'SN'}, {key:'admNo', label:'Admission No.'}, {key:'name', label:'Full Name', left:true}, {key:'gender', label:'Gender'},
      {key:'dob', label:'Date of Birth'}, {key:'age', label:'Age'}, {key:'parent', label:'Parent'}, {key:'className', label:'Class'},
      {key:'status', label:'Status'}, {key:'enrolled', label:'Enrollment Date'}, {key:'contact', label:'Contact'}
    ], rows
  });
}

async function renderReportPupilRegister(){
  const main = document.getElementById('mainArea');
  const rows = []; let sn=0;
  for(const ck of ALL_CLASS_ORDER){
    if(MOCK_ORDER.includes(ck)) continue;
    const students = await loadClassData(App.currentTermId, ck);
    students.forEach(s=>{ sn++; rows.push({
      sn, admNo:s.admNo||'', name:s.name, className:CLASS_LABEL[ck].replace(/&mdash;/g,'-'), gender:s.gender==='M'?'M':s.gender==='F'?'F':'—',
      dob:formatSchoolDate(s.dob), age:ageFromDob(s.dob) ?? '—', parent:s.guardianName||'—', contact:s.guardianPhone||'—', address:s.guardianAddress||'—'
    }); });
  }
  reportTablePage(main, {
    stateKey:'rep_register', title:'Pupil Register', subtitle:`Traditional school register, grouped by class for filing &middot; ${currentTermName()}`,
    printLogo:true, printGroupKey:'className',
    columns:[
      {key:'sn', label:'SN'}, {key:'admNo', label:'Adm. No.'}, {key:'name', label:'Name', left:true}, {key:'className', label:'Class'},
      {key:'gender', label:'Gender'}, {key:'dob', label:'D.O.B'}, {key:'age', label:'Age'}, {key:'parent', label:'Parent/Guardian', left:true},
      {key:'contact', label:'Contact'}, {key:'address', label:'Address', left:true}
    ], rows
  });
}

async function renderReportParents(){
  const main = document.getElementById('mainArea');
  const guardians = await DB.get('guardians', {});
  const byParent = {};
  for(const ck of ALL_CLASS_ORDER){
    if(MOCK_ORDER.includes(ck)) continue;
    const students = await loadClassData(App.currentTermId, ck);
    students.forEach(s=>{
      const g = guardians[s.id]||{};
      const name = (s.guardianName || g.name || '').trim();
      if(!name) return;
      const phone = s.guardianPhone || g.phone || '—';
      const address = s.guardianAddress || g.address || '—';
      const key = name.toLowerCase()+'::'+phone;
      byParent[key] = byParent[key] || { name, phone, address, children: [] };
      byParent[key].children.push(`${s.name} (${s.admNo||'—'}, ${CLASS_LABEL[ck].replace(/&mdash;/g,'-')})`);
    });
  }
  const rows = Object.values(byParent).map((p,i)=>({ sn:i+1, name:p.name, phone:p.phone, address:p.address, children: p.children.join('; '), count: p.children.length }));
  reportTablePage(main, {
    stateKey:'rep_parents', title:'Parents', subtitle:`${rows.length} parent/guardian record(s) &middot; ${currentTermName()}`,
    columns:[
      {key:'sn', label:'SN'}, {key:'name', label:'Parent Name', left:true}, {key:'phone', label:'Phone'}, {key:'address', label:'Address', left:true},
      {key:'count', label:'No. of Children'}, {key:'children', label:'Children (Name, Adm No, Class)', left:true}
    ], rows
  });
}

async function renderReportAcademic(){
  const main = document.getElementById('mainArea');
  const items = [
    {key:'reports', label:'Examination Results', desc:'Per-pupil report cards with grades and remarks.'},
    {key:'masteranalysis', label:'Subject &amp; Overall Performance', desc:'Cross-class subject averages, overall performance and pass rates.'},
    {key:'rankings', label:'Ranking', desc:'Class rankings by overall average.'},
    {key:'trends', label:'Grade Analysis &amp; Pass Rates', desc:'Grade distribution and performance trends over terms.'},
    {key:'academicrecords', label:'Assessment Summaries', desc:'Cross-term academic record management per pupil.'},
  ];
  main.innerHTML = `
    <div class="page-head"><div><h1>Academic Reports</h1><div class="meta">Centralized access to examination and performance reporting</div></div></div>
    <div class="stat-grid">
      ${items.map(it=>`<div class="stat-card" style="cursor:pointer;text-align:left;" data-goto="${it.key}">
        <div class="label">${it.label}</div><div style="font-size:11.5px;color:var(--ink-soft);margin-top:6px;">${it.desc}</div>
      </div>`).join('')}
    </div>`;
  main.querySelectorAll('[data-goto]').forEach(el=> el.addEventListener('click', ()=> goPage(el.dataset.goto)));
}

async function renderReportAttendancePupils(){
  const main = document.getElementById('mainArea');
  const rows = [];
  for(const ck of ALL_CLASS_ORDER){
    if(MOCK_ORDER.includes(ck)) continue;
    const students = await loadClassData(App.currentTermId, ck);
    if(!students.length) continue;
    const records = await DB.get(`attendance:${App.currentTermId}:${ck}`, {});
    const dates = Object.keys(records);
    let present=0, absent=0, late=0, total=0;
    dates.forEach(d=>{ const day = records[d]||{}; students.forEach((s,i)=>{ const stt = day[i]||'present'; total++; if(stt==='present') present++; else if(stt==='absent') absent++; else if(stt==='late') late++; }); });
    rows.push({
      className: CLASS_LABEL[ck].replace(/&mdash;/g,'-'), pupils: students.length, daysRecorded: dates.length,
      present, absent, late, pct: total? Calc.round1(present/total*100) : null
    });
  }
  reportTablePage(main, {
    stateKey:'rep_att_pupils', title:'Pupil Attendance', subtitle:`Daily &amp; monthly attendance summary &middot; ${currentTermName()}`,
    columns:[
      {key:'className', label:'Class', left:true}, {key:'pupils', label:'Pupils'}, {key:'daysRecorded', label:'Days Recorded'},
      {key:'present', label:'Present'}, {key:'absent', label:'Absent'}, {key:'late', label:'Late'}, {key:'pct', label:'Attendance %'}
    ], rows
  });
}

async function renderReportAttendanceTeachers(){
  const main = document.getElementById('mainArea');
  const teachers = await DB.get('teachers', []);
  const logs = await DB.get('logs', []);
  const byTeacher = {};
  teachers.forEach(t=> byTeacher[t.name] = { name:t.name, logins:0, logouts:0, lastLogin:null, lastLogout:null, totalHours:0 });
  const sessions = {};
  logs.slice().reverse().forEach(l=>{
    const name = l.user;
    if(!byTeacher[name]) return;
    if(/signed in/.test(l.msg)){ byTeacher[name].logins++; byTeacher[name].lastLogin = l.ts; sessions[name] = new Date(l.ts).getTime(); }
    else if(/logged out/.test(l.msg)){ byTeacher[name].logouts++; byTeacher[name].lastLogout = l.ts;
      if(sessions[name]){ byTeacher[name].totalHours += (new Date(l.ts).getTime()-sessions[name])/3600000; delete sessions[name]; } }
  });
  const rows = Object.values(byTeacher).map(t=>({
    name:t.name, logins:t.logins, logouts:t.logouts,
    lastLogin: t.lastLogin? new Date(t.lastLogin).toLocaleString(): '—',
    lastLogout: t.lastLogout? new Date(t.lastLogout).toLocaleString(): '—',
    hours: t.totalHours? Calc.round1(t.totalHours) : 0
  }));
  reportTablePage(main, {
    stateKey:'rep_att_teachers', title:'Teacher Attendance', subtitle:`Derived from sign-in / sign-out activity logs &middot; ${currentTermName()}`,
    columns:[
      {key:'name', label:'Teacher', left:true}, {key:'logins', label:'Logins'}, {key:'logouts', label:'Logouts'},
      {key:'lastLogin', label:'Last Login'}, {key:'lastLogout', label:'Last Logout'}, {key:'hours', label:'Working Hours'}
    ], rows
  });
}

async function renderReportTeachers(){
  const main = document.getElementById('mainArea');
  const teachers = await DB.get('teachers', []);
  const rows = [];
  for(const t of teachers){
    const a = await teacherAssignmentsFor(t.name);
    rows.push({ teacherId:t.teacherId||'—', name:t.name, phone:t.phone||'—', email:t.email||'—', status:t.status||'Active',
      classes: a.classes.join(', ')||'', subjects: a.subjects.join(', ')||'' });
  }
  reportTablePage(main, {
    stateKey:'rep_teachers', title:'Teachers', subtitle:`${rows.length} staff on record`,
    columns:[
      {key:'teacherId', label:'Teacher ID'}, {key:'name', label:'Name', left:true}, {key:'phone', label:'Phone'},
      {key:'email', label:'Email'}, {key:'status', label:'Status'}, {key:'classes', label:'Assigned Classes', left:true}, {key:'subjects', label:'Assigned Subjects', left:true}
    ], rows
  });
}

async function renderReportSubjects(){
  const main = document.getElementById('mainArea');
  const allocations = await DB.get('subjectAllocations', {});
  const bySubject = {};
  ALL_CLASS_ORDER.forEach(ck=>{
    subjectsFor(ck).forEach(su=>{
      bySubject[su] = bySubject[su] || { code: su, name: subjName(su), teachers: new Set(), classes: new Set() };
      bySubject[su].classes.add(CLASS_LABEL[ck].replace(/&mdash;/g,'-'));
      const t = allocations[ck+'::'+su]; if(t) bySubject[su].teachers.add(t);
    });
  });
  const rows = Object.values(bySubject).map(s=>({ name:s.name, code:s.code, teachers: Array.from(s.teachers).join(', ')||'—', classes: Array.from(s.classes).join(', ') }));
  reportTablePage(main, {
    stateKey:'rep_subjects', title:'Subjects', subtitle:`${rows.length} subjects across all classes`,
    columns:[
      {key:'name', label:'Subject Name', left:true}, {key:'code', label:'Subject Code'},
      {key:'teachers', label:'Assigned Teachers', left:true}, {key:'classes', label:'Classes Offering', left:true}
    ], rows
  });
}

async function renderReportClasses(){
  const main = document.getElementById('mainArea');
  const classTeachers = await DB.get('classTeachers', {});
  const rows = [];
  for(const ck of ALL_CLASS_ORDER){
    const students = await loadClassData(App.currentTermId, ck);
    rows.push({
      className: CLASS_LABEL[ck].replace(/&mdash;/g,'-'),
      stream: MOCK_ORDER.includes(ck) ? 'Grade 7 Exams' : ((students[0]&&students[0].section) || '—'),
      teacher: classTeachers[ck] || '—', pupils: students.length
    });
  }
  reportTablePage(main, {
    stateKey:'rep_classes', title:'Classes', subtitle:`${ALL_CLASS_ORDER.length} classes configured &middot; ${currentTermName()}`,
    columns:[
      {key:'className', label:'Class', left:true}, {key:'stream', label:'Stream'}, {key:'teacher', label:'Class Teacher'}, {key:'pupils', label:'No. of Pupils'}
    ], rows
  });
}

async function renderReportUsers(){
  const main = document.getElementById('mainArea');
  const users = await DB.get('users', {});
  const presence = (window.FirebasePresence && window.FirebasePresence.snapshot) || {};
  const presenceByUid = presence;
  const rows = Object.values(users).map(u=>{
    const p = presenceByUid[u.uid];
    return {
      name:u.name, username:u.username, role:u.role,
      status: u.status==='Pending Approval' ? `Pending (${u.requestedRole})` : (u.status||'Active'),
      created: u.createdAt? new Date(u.createdAt).toLocaleDateString():'—',
      online: p&&p.online ? 'Online' : 'Offline'
    };
  });
  reportTablePage(main, {
    stateKey:'rep_users', title:'Users', subtitle:`${rows.length} account(s)${window.FirebasePresence&&window.FirebasePresence.connected? ' — live status via Supabase':' — connecting to Supabase for live status'}`,
    columns:[
      {key:'name', label:'Name', left:true}, {key:'username', label:'Username'}, {key:'role', label:'Role'},
      {key:'status', label:'Status'}, {key:'created', label:'Account Created'}, {key:'online', label:'Active/Offline'}
    ], rows
  });
}
