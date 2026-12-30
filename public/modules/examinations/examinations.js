function examEsc(s){
  return String(s ?? '').replace(/[&<>"']/g, ch=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
}
function examCanWrite(){
  return !!(App.session && roleAllows('examinations') && !['Parent','Student'].includes(App.session.role));
}
function examCanEdit(exam){
  if(canManageExams()) return true;
  return !!(App.session && exam && exam.createdBy === App.session.uid && exam.status !== 'Locked');
}
function examStatusBadge(status){
  const cls = status === 'Active' ? 'A' : status === 'Draft' ? 'Bplus' : status === 'Locked' ? 'C' : 'dash';
  return `<span class="badge grade-${cls}">${examEsc(status || 'Active')}</span>`;
}
function examTermOptionsHtml(academicYearId, selected){
  const terms = (App.terms || []).filter(t=>termAcademicYearId(t) === academicYearId);
  return terms.map(t=>`<option value="${t.id}" ${t.id===selected?'selected':''}>${examEsc(t.name)}</option>`).join('');
}
function examYearOptionsHtml(selected){
  const years = (SETTINGS && SETTINGS.academicYears && SETTINGS.academicYears.length) ? SETTINGS.academicYears : [activeAcademicYear()];
  return years.map(y=>`<option value="${y.id}" ${y.id===selected?'selected':''}>${examEsc(y.name)}${y.status==='active'?' (active)':''}</option>`).join('');
}
function examClassOptionsHtml(keys, selected){
  return keys.map(ck=>`<option value="${ck}" ${ck===selected?'selected':''}>${examEsc(classLabel(ck))}</option>`).join('');
}
function examScoreRecordCount(scoreBook){
  let n = 0;
  Object.values(scoreBook || {}).forEach(bySubject=>{
    Object.values(bySubject || {}).forEach(rec=>{
      const v = rec && typeof rec === 'object' ? rec.score : rec;
      if(v !== '' && v !== null && v !== undefined && !isNaN(Number(v))) n++;
    });
  });
  return n;
}

async function renderExaminations(){
  const main = document.getElementById('mainArea');
  if(!roleAllows('examinations')){
    main.innerHTML = `<div class="page-head"><div><h1>Exams</h1></div></div><div class="empty-note">You do not have access to the Exams module.</div>`;
    return;
  }

  let exams = await loadExams();
  const visibleClasses = await visibleClassKeysForSession();
  const visibleExams = await visibleExamsForSession(exams);
  App.examTermFilter = App.examTermFilter === undefined ? App.currentTermId : App.examTermFilter;
  App.examStatusFilter = App.examStatusFilter || 'notArchived';
  App.examClassFilter = visibleClasses.includes(App.examClassFilter) ? App.examClassFilter : '';

  let filtered = visibleExams.slice();
  if(App.examTermFilter) filtered = filtered.filter(ex=>ex.termId === App.examTermFilter);
  if(App.examClassFilter) filtered = filtered.filter(ex=>ex.classKey === App.examClassFilter);
  if(App.examStatusFilter === 'notArchived') filtered = filtered.filter(ex=>ex.status !== 'Archived');
  else if(App.examStatusFilter !== 'all') filtered = filtered.filter(ex=>ex.status === App.examStatusFilter);
  filtered.sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));

  const scoreCounts = {};
  await Promise.all(filtered.map(async ex=>{ scoreCounts[ex.id] = examScoreRecordCount(await loadExamScores(ex.id)); }));
  const canCreate = examCanWrite();
  const activeCount = visibleExams.filter(ex=>ex.status === 'Active').length;
  const lockedCount = visibleExams.filter(ex=>ex.status === 'Locked').length;
  const archivedCount = visibleExams.filter(ex=>ex.status === 'Archived').length;

  main.innerHTML = `
    <div class="page-head">
      <div><h1>Exams</h1><div class="meta">Create the examination context before scores are entered</div></div>
      <div class="head-actions">
        ${canCreate ? `<button class="btn sm" id="addExamBtn">+ Create exam</button>` : ''}
      </div>
    </div>
    <div class="empty-note">&#8505;&nbsp; Exams are class-based. Sections remain on the pupil roster for organization, but they do not create duplicate exams.</div>
    <div class="stat-grid">
      <div class="stat-card"><div class="label">Visible Exams</div><div class="value">${visibleExams.length}</div></div>
      <div class="stat-card"><div class="label">Active</div><div class="value">${activeCount}</div></div>
      <div class="stat-card"><div class="label">Locked</div><div class="value">${lockedCount}</div></div>
      <div class="stat-card"><div class="label">Archived</div><div class="value">${archivedCount}</div></div>
    </div>
    <div class="panel">
      <h2>Exam Filters</h2>
      <div class="field-grid">
        <div class="field"><label>Term</label><select id="examTermFilter"><option value="">All terms</option>${(App.terms||[]).map(t=>`<option value="${t.id}" ${App.examTermFilter===t.id?'selected':''}>${examEsc(t.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Class</label><select id="examClassFilter"><option value="">All visible classes</option>${examClassOptionsHtml(visibleClasses, App.examClassFilter)}</select></div>
        <div class="field"><label>Status</label><select id="examStatusFilter">
          <option value="notArchived" ${App.examStatusFilter==='notArchived'?'selected':''}>All except archived</option>
          ${EXAM_STATUSES.map(s=>`<option value="${s}" ${App.examStatusFilter===s?'selected':''}>${s}</option>`).join('')}
          <option value="all" ${App.examStatusFilter==='all'?'selected':''}>All statuses</option>
        </select></div>
      </div>
    </div>
    <div class="panel">
      <div class="table-wrap"><table>
        <thead><tr><th class="sn-th">SN</th><th class="left">Exam</th><th>Type</th><th>Academic Year</th><th>Term</th><th class="left">Class</th><th>Grading</th><th>Max</th><th>Status</th><th>Scores</th><th></th></tr></thead>
        <tbody>${filtered.map((ex,i)=>{
          const group = ((SETTINGS && SETTINGS.gradingGroups) || DEFAULT_GRADING_GROUPS)[gradingGroupForExam(ex)] || {};
          return `<tr>
            <td class="sn-cell">${i+1}</td>
            <td class="name-cell">${examEsc(ex.name)}${ex.description?`<div style="font-weight:400;color:var(--ink-soft);font-size:11px;margin-top:2px;">${examEsc(ex.description)}</div>`:''}</td>
            <td class="num">${examEsc(ex.type || 'Test')}</td>
            <td class="num">${examEsc(ex.academicYear || termAcademicYearName(termById(ex.termId)))}</td>
            <td class="num">${examEsc(termDisplayName(ex.termId))}</td>
            <td class="left">${examEsc(classLabel(ex.classKey))}</td>
            <td class="num">${examEsc(group.label || gradingGroupForExam(ex))}</td>
            <td class="num">${maxScoreForExam(ex)}</td>
            <td>${examStatusBadge(ex.status)}</td>
            <td class="num">${scoreCounts[ex.id] || 0}</td>
            <td>
              <button class="edit-col-btn" data-scoreexam="${ex.id}">Enter scores</button>
              ${examCanEdit(ex)? `<button class="edit-col-btn" data-editexam="${ex.id}">Edit</button>` : ''}
              ${canManageExams()? `<button class="del-col-btn" data-archiveexam="${ex.id}">${ex.status==='Archived'?'Restore':'Archive'}</button>` : ''}
            </td>
          </tr>`;
        }).join('') || `<tr><td colspan="11" style="text-align:center;padding:20px;color:var(--ink-soft);">No exams match the current filters.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;

  const addBtn = document.getElementById('addExamBtn');
  if(addBtn) addBtn.onclick = ()=> openExamModal(exams, null, visibleClasses);
  optionalChangeTarget('examTermFilter').onchange = e=>{ App.examTermFilter = e.target.value; renderExaminations(); };
  optionalChangeTarget('examClassFilter').onchange = e=>{ App.examClassFilter = e.target.value; renderExaminations(); };
  optionalChangeTarget('examStatusFilter').onchange = e=>{ App.examStatusFilter = e.target.value; renderExaminations(); };
  document.querySelectorAll('[data-scoreexam]').forEach(btn=> btn.addEventListener('click', ()=>{
    const exam = filtered.find(ex=>ex.id === btn.dataset.scoreexam);
    if(!exam) return;
    App.seSelectedExamId = exam.id;
    App.currentClass = exam.classKey;
    goPage('scoreentry');
  }));
  document.querySelectorAll('[data-editexam]').forEach(btn=> btn.addEventListener('click', ()=>{
    const exam = exams.find(ex=>ex.id === btn.dataset.editexam);
    if(exam) openExamModal(exams, exam, visibleClasses);
  }));
  document.querySelectorAll('[data-archiveexam]').forEach(btn=> btn.addEventListener('click', async ()=>{
    const exam = exams.find(ex=>ex.id === btn.dataset.archiveexam);
    if(!exam) return;
    const nextStatus = exam.status === 'Archived' ? 'Active' : 'Archived';
    if(nextStatus === 'Archived' && !confirm(`Archive "${exam.name}"? Historical scores remain stored and reports can still be viewed when archived exams are included.`)) return;
    exam.status = nextStatus;
    await saveExams(exams);
    await logAction(`${nextStatus === 'Archived' ? 'Archived' : 'Restored'} exam ${exam.name}`);
    renderExaminations();
  }));
}

async function openExamModal(exams, existing, visibleClasses){
  visibleClasses = visibleClasses || await visibleClassKeysForSession();
  if(!visibleClasses.length){
    alert('No classes are available for your account. Ask an Administrator to assign your class access first.');
    return;
  }
  const activeYear = activeAcademicYear();
  const seed = normalizeExam(existing || { academicYearId:activeYear.id, termId:App.currentTermId, classKey:visibleClasses.includes(App.currentClass)?App.currentClass:visibleClasses[0], status:'Active' });
  if(!visibleClasses.includes(seed.classKey)) seed.classKey = visibleClasses[0];
  if(!App.terms.some(t=>t.id === seed.termId && termAcademicYearId(t) === seed.academicYearId)){
    const firstTerm = (App.terms || []).find(t=>termAcademicYearId(t) === seed.academicYearId);
    if(firstTerm) seed.termId = firstTerm.id;
  }
  const isEdit = !!existing;

  document.getElementById('modalCard').className = 'modal wide';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head">
      <div><h3>${isEdit?'Edit exam':'Create exam'}</h3><div class="sub">Define the year, term, class and grading context before scores are entered</div></div>
      <button class="modal-close" id="exClose">&times;</button>
    </div>
    <div class="modal-body">
      <div class="field-grid">
        <div class="field"><label>Exam Type</label><select id="exType">${EXAM_TYPES.map(t=>`<option value="${t}" ${seed.type===t?'selected':''}>${t}</option>`).join('')}</select></div>
        <div class="field"><label>Exam Name</label><input type="text" id="exName" value="${escAttr(seed.name || '')}" placeholder="e.g. Grade 7 Mathematics Test"></div>
        <div class="field"><label>Academic Year</label><select id="exYear">${examYearOptionsHtml(seed.academicYearId)}</select></div>
        <div class="field"><label>Term</label><select id="exTerm">${examTermOptionsHtml(seed.academicYearId, seed.termId)}</select></div>
        <div class="field"><label>Class</label><select id="exClass">${examClassOptionsHtml(visibleClasses, seed.classKey)}</select></div>
        <div class="field"><label>Grading System</label><select id="exGrading">${gradingGroupOptionsHtml(seed.gradingGroup)}</select></div>
        <div class="field"><label>Exam Status</label><select id="exStatus">${EXAM_STATUSES.map(s=>`<option value="${s}" ${seed.status===s?'selected':''}>${s}</option>`).join('')}</select></div>
        <div class="field"><label>Exam Date</label><input type="date" id="exDate" value="${escAttr(seed.date || '')}"></div>
      </div>
      <div class="field" style="margin-bottom:14px;"><label>Optional Description</label><textarea id="exDesc" placeholder="Notes for teachers or report cards">${examEsc(seed.description || '')}</textarea></div>
      <div class="empty-note">&#8505;&nbsp; Class is the assignment boundary. Pupils from all sections inside the selected class are loaded during score entry.</div>
      <div class="modal-actions">
        <button class="btn line sm" id="exCancel">Cancel</button>
        <button class="btn sm" id="exSave">${isEdit?'Save changes':'Create exam'}</button>
      </div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('exClose').onclick = closeModal;
  document.getElementById('exCancel').onclick = closeModal;
  optionalChangeTarget('exYear').onchange = e=>{
    const termSel = document.getElementById('exTerm');
    termSel.innerHTML = examTermOptionsHtml(e.target.value, '');
  };
  optionalChangeTarget('exClass').onchange = e=>{
    const group = Calc.groupFor(e.target.value);
    const grading = document.getElementById('exGrading');
    if(grading && grading.querySelector(`option[value="${group}"]`)) grading.value = group;
  };
  document.getElementById('exSave').onclick = async ()=>{
    const name = document.getElementById('exName').value.trim();
    const termId = document.getElementById('exTerm').value;
    const classKey = document.getElementById('exClass').value;
    if(!name){ alert('Please enter an exam name.'); return; }
    if(!termId){ alert('Create or select a term for this academic year first.'); return; }
    if(!classKey){ alert('Please select a class.'); return; }
    if(!(await userCanSeeClass(classKey))){ alert('You are not authorized to create or edit exams for this class.'); return; }
    const duplicate = exams.some(ex=> ex.id !== seed.id && ex.termId === termId && ex.classKey === classKey && String(ex.name || '').trim().toLowerCase() === name.toLowerCase());
    if(duplicate){ alert('An exam with this name already exists for the selected term and class.'); return; }
    const term = termById(termId);
    const year = academicYearById(document.getElementById('exYear').value);
    const saved = normalizeExam({
      ...(existing || {}),
      id: seed.id,
      name,
      type: document.getElementById('exType').value,
      academicYearId: year.id,
      academicYear: year.name,
      termId,
      classKey,
      gradingGroup: document.getElementById('exGrading').value,
      status: document.getElementById('exStatus').value,
      date: document.getElementById('exDate').value,
      description: document.getElementById('exDesc').value.trim(),
      createdAt: existing && existing.createdAt ? existing.createdAt : Date.now(),
      createdBy: existing && existing.createdBy ? existing.createdBy : ((App.session && App.session.uid) || ''),
      updatedAt: Date.now(),
      termName: term ? term.name : ''
    });
    const idx = exams.findIndex(ex=>ex.id === saved.id);
    if(idx >= 0) exams[idx] = saved; else exams.push(saved);
    await saveExams(exams);
    await logAction(`${isEdit?'Updated':'Created'} exam ${saved.name} (${classLabel(saved.classKey)})`);
    closeModal();
    App.examTermFilter = saved.termId;
    App.examClassFilter = saved.classKey;
    App.examStatusFilter = 'notArchived';
    renderExaminations();
  };
}
