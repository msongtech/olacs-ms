function canDeletePupil(){ return App.session && ['Super Administrator','Developer'].includes(App.session.role); }

async function renderEnrollment(){
  const main = document.getElementById('mainArea');
  if(MOCK_ORDER.includes(App.currentClass)) App.currentClass = 'GRADE 1';
  const ck = App.currentClass;
  const editMode = App.enrollmentInlineEdit === true;
  const students = await loadClassData(App.currentTermId, ck);
  const tid = 'enrollRoll';
  const st = editMode ? null : TableUI.state(tid, {pageSize:10});
  const withIdx = students.map((s,i)=>({...s, _i:i}));
  const filtered = editMode ? withIdx : TableUI.filterSort(withIdx, st, {searchFields:['name','admNo','section','guardianName','guardianPhone']});
  const pg = editMode ? {pageRows:withIdx} : TableUI.paginate(filtered, st);
  const sections = sectionsForClass(ck).map(sec=>sec.name);
  const canDel = canDeletePupil();
  const savedMessage=App.enrollmentSavedMessage || '';
  App.enrollmentSavedMessage='';
  const tableHead=editMode ? `
    <tr><th class="sn-th">SN</th><th class="left">Pupil name</th><th>Admission No.</th><th>Section</th><th>Gender</th>
      <th>Date of birth</th><th>Age</th><th>Joined school</th><th>Place of birth</th><th>Country of birth</th><th>Nationality</th>
      <th>Home language</th><th>Guardian name</th><th>Guardian phone</th><th>Guardian address</th><th>Optional subjects</th></tr>` : `
    <tr><th class="sn-th">SN</th>${TableUI.sortTh(tid,'name','Name',{cls:'left freeze-name'})}
      ${TableUI.sortTh(tid,'admNo','Admission No.')}${TableUI.sortTh(tid,'section','Section')}
      <th>Gender</th>${TableUI.sortTh(tid,'dob','Date of birth')}<th>Age</th><th>Guardian</th><th></th></tr>`;
  const tableRows=editMode ? renderEnrollmentEditRows(students,ck) : pg.pageRows.map(s=>{
    const i=s._i, age=ageFromDob(s.dob);
    return `<tr><td class="sn-cell">${i+1}</td><td class="name-cell" data-open="${i}">${s.name}</td><td class="num">${s.admNo||'—'}</td><td class="num">${s.section||'—'}</td>
      <td class="num">${s.gender==='M'?'Male':s.gender==='F'?'Female':'—'}</td><td class="num">${formatSchoolDate(s.dob)}</td><td class="num">${age===null?'—':age}</td><td class="num">${s.guardianName||'—'}</td>
      <td><button class="edit-col-btn" data-edit="${i}">Edit</button>${canDel? ` <button class="del-col-btn" data-delpupil="${i}">Delete</button>`:''}</td></tr>`;
  }).join('') || `<tr><td colspan="9" style="text-align:center;padding:20px;color:var(--ink-soft);">No pupils enrolled yet.</td></tr>`;

  main.innerHTML = `
    <div class="page-head"><div><h1>Enrollment</h1><div class="meta">Pupil registration &mdash; personal &amp; contact details only &middot; <b>${currentTermName()}</b></div></div>
      <div class="head-actions">
        <button class="btn line sm" id="bulkEditBtn">${editMode?'Cancel table edit':'Bulk edit pupils'}</button>
        ${editMode ? `<button class="btn sm" id="bulkEditSaveBtn">Save changes</button>` : `<button class="btn line sm" id="bulkEnrollBtn">Bulk enrollment</button><button class="btn sm" id="enrollAddBtn">+ Enroll pupil</button>`}
      </div></div>
    ${savedMessage ? `<div class="empty-note enroll-save-message">${savedMessage}</div>` : ''}
    ${editMode ? `<div class="empty-note">&#8505;&nbsp; Edit each pupil directly in the table, including guardian contact details. Age is calculated from date of birth and cannot be edited here. Save changes to update the full ${students.length}-pupil ${CLASS_LABEL[ck].replace(/&mdash;/g,'-')} roll.</div>` : `<div class="empty-note">&#8505;&nbsp; This is the only place pupils are created, and the only place their name, admission number, section or personal details are edited. Every other module (Score Entry, Class Summary, Reports&hellip;) reads pupil identity from here and can only add scores and term records for pupils already enrolled.</div>`}
    ${editMode ? '' : `<div class="class-strip">${groupChips(ck, {hideExam:true})}</div>`}
    <div class="panel">
      <h2>${CLASS_LABEL[ck]} roll</h2>
      <div class="panel-sub">${students.length} pupils enrolled.${editMode?' All pupils are shown for inline editing.':''}</div>
      ${editMode ? `<div id="enrollBulkEditError" class="empty-note enroll-edit-error" style="display:none;"></div>` : TableUI.toolbarHtml(tid, {placeholder:'Search name, admission no., guardian…', filterOptions: sections.length? [{key:'section', label:'All sections', options:sections}] : []})}
      <div class="table-wrap freeze-col ${editMode?'enroll-inline-wrap':''}"><table class="${editMode?'enroll-edit-table':''}">
        <thead>${tableHead}</thead>
        <tbody>${tableRows}</tbody>
      </table></div>
      ${editMode ? '' : TableUI.paginationHtml(tid, pg)}
    </div>
  `;
  if(!editMode){
    wireClassChips(renderEnrollment);
    TableUI.wire(tid, renderEnrollment);
    document.getElementById('enrollAddBtn').onclick = ()=>openEnrollmentModal(ck, null, renderEnrollment);
    document.getElementById('bulkEnrollBtn').onclick = ()=>openBulkEnrollModal(ck, students, renderEnrollment);
    document.querySelectorAll('[data-open],[data-edit]').forEach(el=> el.addEventListener('click', ()=>openEnrollmentModal(ck, +(el.dataset.open ?? el.dataset.edit), renderEnrollment)));
    document.querySelectorAll('[data-delpupil]').forEach(btn=> btn.addEventListener('click', ()=> openDeletePupilModal(ck, +btn.dataset.delpupil, students, renderEnrollment)));
  } else {
    document.querySelectorAll('.enroll-inline-dob').forEach(input=>input.addEventListener('change',()=>{
      const age=ageFromDob(input.value), ageCell=document.getElementById(`enrollAge_${input.dataset.idx}`);
      if(ageCell) ageCell.textContent=age===null?'—':age;
    }));
  }
  document.getElementById('bulkEditBtn').onclick = async ()=>{ App.enrollmentInlineEdit=!editMode; await renderEnrollment(); };
  if(editMode) document.getElementById('bulkEditSaveBtn').onclick = ()=>saveEnrollmentInlineEdits(ck,students,renderEnrollment);
}

function enrollmentAttr(value){
  return String(value ?? '').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function enrollmentInlineInput(idx,key,value,type,extra){
  const cls='enroll-inline-input'+(key==='dob'?' enroll-inline-dob':'');
  return `<input class="${cls}" id="enrollEdit_${idx}_${key}" type="${type||'text'}" value="${enrollmentAttr(value)}" ${extra||''}>`;
}
function enrollmentFieldEqual(a,b){
  if(Array.isArray(a) || Array.isArray(b)) return JSON.stringify(Array.isArray(a)?a:[])===JSON.stringify(Array.isArray(b)?b:[]);
  return String(a ?? '')===String(b ?? '');
}
function enrollmentOptionalSubjectMarkup(ck, selected){
  const subjectCodes=optionalSubjectsFor(ck);
  if(!subjectCodes.length) return '<div class="empty-note">No optional subjects are configured for this class.</div>';
  const checkedSubjects=Array.isArray(selected)?selected:[];
  return subjectCodes.map(su=>`<label style="font-size:12.5px;margin-right:14px;display:inline-block;margin-bottom:6px;"><input type="checkbox" class="fOptSubj" value="${enrollmentAttr(su)}" ${checkedSubjects.includes(su)?'checked':''}> ${enrollmentAttr(subjName(su))} (${enrollmentAttr(su)})</label>`).join('');
}
function renderEnrollmentEditRows(students,ck){
  if(!students.length) return `<tr><td colspan="16" style="text-align:center;padding:20px;color:var(--ink-soft);">No pupils enrolled yet.</td></tr>`;
  const subjectCodes=optionalSubjectsFor(ck);
  return students.map((student,i)=>{
    const age=ageFromDob(student.dob);
    const checked=Array.isArray(student.optionalSubjects)?student.optionalSubjects:[];
    const subjects=subjectCodes.length ? subjectCodes.map(code=>`<label class="enroll-inline-subject"><input type="checkbox" class="enroll-inline-subject-check" data-idx="${i}" value="${enrollmentAttr(code)}" ${checked.includes(code)?'checked':''}> ${subjName(code)}</label>`).join('') : '<span class="enroll-inline-none">None configured</span>';
    return `<tr>
      <td class="sn-cell">${i+1}</td>
      <td>${enrollmentInlineInput(i,'name',student.name,'text','aria-label="Pupil name"')}</td>
      <td>${enrollmentInlineInput(i,'admNo',student.admNo,'text','aria-label="Admission number"')}</td>
      <td>${enrollmentInlineInput(i,'section',student.section,'text','aria-label="Section"')}</td>
      <td><select class="enroll-inline-select" id="enrollEdit_${i}_gender" aria-label="Gender"><option value="" ${!student.gender?'selected':''}>—</option><option value="M" ${student.gender==='M'?'selected':''}>Male</option><option value="F" ${student.gender==='F'?'selected':''}>Female</option></select></td>
      <td>${enrollmentInlineInput(i,'dob',normalizeSchoolDate(student.dob),'date',`data-idx="${i}" max="${normalizeSchoolDate(new Date())}" aria-label="Date of birth"`)}</td>
      <td class="num" id="enrollAge_${i}">${age===null?'—':age}</td>
      <td>${enrollmentInlineInput(i,'joinedDate',normalizeSchoolDate(student.joinedDate),'date','aria-label="Joined school date"')}</td>
      <td>${enrollmentInlineInput(i,'placeOfBirth',student.placeOfBirth,'text','aria-label="Place of birth"')}</td>
      <td>${enrollmentInlineInput(i,'countryOfBirth',student.countryOfBirth,'text','aria-label="Country of birth"')}</td>
      <td>${enrollmentInlineInput(i,'nationality',student.nationality,'text','aria-label="Nationality"')}</td>
      <td>${enrollmentInlineInput(i,'homeLanguage',student.homeLanguage,'text','aria-label="Home language"')}</td>
      <td>${enrollmentInlineInput(i,'guardianName',student.guardianName,'text','aria-label="Guardian name"')}</td>
      <td>${enrollmentInlineInput(i,'guardianPhone',student.guardianPhone,'tel','aria-label="Guardian phone"')}</td>
      <td>${enrollmentInlineInput(i,'guardianAddress',student.guardianAddress,'text','aria-label="Guardian address"')}</td>
      <td class="enroll-inline-subjects">${subjects}</td>
    </tr>`;
  }).join('');
}

function openDeletePupilModal(ck, idx, students, onDone){
  if(!canDeletePupil()){ alert('Deleting a pupil is restricted to Super Administrator and Developer roles.'); return; }
  const student = students[idx];
  if(!student) return;
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Delete pupil</h3><div class="sub">${student.name} &middot; ${CLASS_LABEL[ck].replace(/&mdash;/g,'-')}</div></div><button class="modal-close" id="dpClose">&times;</button></div>
    <div class="modal-body">
      <div class="empty-note" style="background:#FBE7E7;">&#9888;&nbsp; This permanently removes ${student.name}'s enrollment, scores and history for this class and term. This action is logged.</div>
      <div class="field" style="margin-bottom:14px;"><label>Reason for deletion (required)</label><select id="dpReason"><option value="">Choose a reason</option>${deleteReasons().map(r=>`<option>${escAttr(r)}</option>`).join('')}</select></div>
      <div class="modal-actions">
        <button class="btn line sm" id="dpCancel">Cancel</button>
        <button class="btn sm" id="dpConfirm" style="background:var(--bad);">Delete pupil</button>
      </div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('dpClose').onclick = closeModal;
  document.getElementById('dpCancel').onclick = closeModal;
  document.getElementById('dpConfirm').onclick = async ()=>{
    const reason = document.getElementById('dpReason').value.trim();
    if(!reason){ alert('Please provide a reason for deleting this pupil.'); return; }
    document.getElementById('dpConfirm').disabled = true;
    // Save the reason on the record first, so the archive copy carries it.
    student.deleteReason = reason;
    await saveClassData(App.currentTermId, ck);
    if(!(await FB.push())){ alert('Could not reach the database, so the pupil was not deleted.'); closeModal(); return; }
    students.splice(students.indexOf(student),1);
    await saveClassData(App.currentTermId, ck);
    const now = new Date();
    await logAction(`Deleted pupil ${student.name} (${CLASS_LABEL[ck]}) — reason: ${reason} — by ${App.session.name} on ${now.toLocaleDateString()} at ${now.toLocaleTimeString()}`);
    closeModal(); if(onDone) onDone();
  };
}

async function findEnrollmentDuplicate(row, targetCk, originalCk, originalIdx){
  const adm = (row.admNo || '').trim().toUpperCase();
  const name = (row.name || '').trim().toLowerCase();
  for(const classKey of academicClassKeys({includeArchived:true})){
    const roster = await loadClassData(App.currentTermId, classKey);
    for(let i=0;i<roster.length;i++){
      if(classKey === originalCk && i === originalIdx) continue;
      const s = roster[i];
      if(row.id && s.id === row.id) return {classKey, student:s, reason:'same pupil ID'};
      if(adm && (s.admNo || '').trim().toUpperCase() === adm) return {classKey, student:s, reason:'same admission number'};
      if(name && row.dob && (s.name || '').trim().toLowerCase() === name && normalizeSchoolDate(s.dob) === normalizeSchoolDate(row.dob)) return {classKey, student:s, reason:'same name and date of birth'};
    }
  }
  return null;
}

function openEnrollmentModal(ck, idx, onSaved, initialStudent){
  const students = App.data[App.currentTermId][ck];
  const isNew = idx === null;
  const student = isNew ? Object.assign({ id: uid(), name:'', admNo: suggestAdmNo(ck), gender:'', section:'', dob:'', joinedDate:'', placeOfBirth:'', countryOfBirth:'', nationality:'', homeLanguage:'', scores:{}, teacherComment:'', headComment:'', attendance:'', conduct:'', homework:'', behaviour:'' }, initialStudent || {}) : students[idx];
  const dobInputValue=normalizeSchoolDate(student.dob);
  const joinedInputValue=normalizeSchoolDate(student.joinedDate);
  const unreadableDob=!!student.dob && !dobInputValue;
  const futureDob=!!dobInputValue && !validatePupilDob(dobInputValue).ok;
  const classChoices = academicClassKeys();
  const currentSectionOptions = sectionOptionsHtml(ck, student.section, {includeInactive:true});
  let optionalSubjectClass=ck;
  const optionalSubjectsByClass={};
  optionalSubjectsByClass[ck]=(student.optionalSubjects||[]).filter(su=>optionalSubjectsFor(ck).includes(su));

  document.getElementById('modalCard').className = 'modal wide';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head">
      <div><h3>${isNew? 'Enroll pupil' : student.name || 'Edit pupil'}</h3><div class="sub">${CLASS_LABEL[ck]} &middot; ${currentTermName()} &middot; personal &amp; contact details only</div></div>
      <button class="modal-close" id="mClose">&times;</button>
    </div>
    <div class="modal-body">
      <div class="panel-sub" style="margin-bottom:8px;">Personal details</div>
      <div class="field-grid">
        <div class="field"><label>First name</label><input type="text" id="fFirst" value="${escAttr((student.name||'').split(' ')[0]||'')}" placeholder="First name"></div>
        <div class="field"><label>Surname</label><input type="text" id="fSurname" value="${escAttr((student.name||'').split(' ').slice(1).join(' '))}" placeholder="Surname"></div>
        <div class="field"><label>Admission / enrollment no.</label><input type="text" id="fAdm" value="${escAttr(student.admNo||'')}" placeholder="Auto-generated"></div>
        <div class="field"><label>Class</label><select id="fClass">${classChoices.map(k=>`<option value="${k}" ${k===ck?'selected':''}>${CLASS_LABEL[k].replace(/&mdash;/g,'-')}</option>`).join('')}</select></div>
        <div class="field"><label>Section</label><select id="fSection">${currentSectionOptions}</select></div>
        <div class="field"><label>Gender</label><select id="fGender">
          <option value="" ${!student.gender?'selected':''}>—</option>
          <option value="M" ${student.gender==='M'?'selected':''}>Male</option>
          <option value="F" ${student.gender==='F'?'selected':''}>Female</option>
        </select></div>
        <div class="field"><label>Date of birth</label><input type="date" id="fDob" max="${normalizeSchoolDate(new Date())}" value="${dobInputValue}" autocomplete="off"><div class="field-hint" id="fDobAgeHint">${unreadableDob?'Saved date could not be read. Select a valid date to replace it; leaving it blank preserves the legacy value.':futureDob?'Saved date is in the future. Choose a date on or before today.':dobInputValue ? `Age today: ${ageFromDob(dobInputValue)} years.` : 'Choose a date in the calendar. Future dates are not allowed.'}</div></div>
        <div class="field"><label>Joined school date</label><input type="date" id="fJoined" value="${joinedInputValue}"></div>
        <div class="field"><label>Place of birth</label><input type="text" id="fPob" value="${escAttr(student.placeOfBirth||'')}"></div>
        <div class="field"><label>Country of birth</label><input type="text" id="fCob" value="${escAttr(student.countryOfBirth||'')}"></div>
        <div class="field"><label>Nationality</label><input type="text" id="fNat" value="${escAttr(student.nationality||'')}"></div>
        <div class="field"><label>Home language</label><input type="text" id="fLang" value="${escAttr(student.homeLanguage||'')}"></div>
      </div>
      <div class="panel-sub" style="margin:14px 0 8px;">Contact information</div>
      <div class="field-grid">
        <div class="field"><label>Parent / guardian name</label><input type="text" id="fGName" value="${escAttr(student.guardianName||'')}"></div>
        <div class="field"><label>Phone number</label><input type="text" id="fGPhone" value="${escAttr(student.guardianPhone||'')}"></div>
      </div>
      <div class="field" style="margin-bottom:14px;"><label>Residential / postal address</label><input type="text" id="fGAddress" value="${escAttr(student.guardianAddress||'')}"></div>
      <div class="panel-sub" style="margin:14px 0 6px;">Optional subjects &mdash; tick only the one(s) this pupil takes</div>
      <div id="fOptSubjWrap">${enrollmentOptionalSubjectMarkup(ck,optionalSubjectsByClass[ck])}</div>
      <div class="empty-note">&#8505;&nbsp; Only the optional subjects ticked here will appear for this pupil in Score Entry, Report Cards, Class Summary, Rankings and Analysis. Core subjects are always included.</div>
      <div class="empty-note">&#8505;&nbsp; Scores, comments and attendance/conduct records aren't entered here &mdash; use Score Entry or Class Summary once this pupil is enrolled.</div>
      <div class="modal-actions">
        ${!isNew? `<button class="btn line sm" id="mDelete" style="margin-right:auto;color:var(--bad);">Remove pupil</button>`:''}
        <button class="btn line sm" id="mCancel">Cancel</button>
        <button class="btn sm" id="mSave">Save</button>
      </div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  optionalChangeTarget('fClass').onchange = ()=>{
    const targetCk = document.getElementById('fClass').value;
    optionalSubjectsByClass[optionalSubjectClass]=Array.from(document.querySelectorAll('.fOptSubj:checked')).map(cb=>cb.value);
    if(!Object.prototype.hasOwnProperty.call(optionalSubjectsByClass,targetCk)){
      const availableSubjects=optionalSubjectsFor(targetCk);
      optionalSubjectsByClass[targetCk]=(student.optionalSubjects||[]).filter(su=>availableSubjects.includes(su));
    }
    optionalSubjectClass=targetCk;
    document.getElementById('fOptSubjWrap').innerHTML=enrollmentOptionalSubjectMarkup(targetCk,optionalSubjectsByClass[targetCk]);
    document.getElementById('fSection').innerHTML = sectionOptionsHtml(targetCk, '', {includeInactive:false});
  };
  optionalChangeTarget('fDob').onchange = ()=>{
    const value=document.getElementById('fDob').value;
    const age=ageFromDob(value);
    document.getElementById('fDobAgeHint').textContent=value && age!==null ? `Age today: ${age} years.` : 'Choose a valid date of birth on or before today.';
  };
  document.getElementById('mClose').onclick = closeModal;
  document.getElementById('mCancel').onclick = closeModal;
  if(!isNew){
    document.getElementById('mDelete').onclick = ()=> openDeletePupilModal(ck, idx, students, onSaved);
  }
  document.getElementById('mSave').onclick = async ()=>{
    const first = document.getElementById('fFirst').value.trim();
    const surname = document.getElementById('fSurname').value.trim();
    const name = [first, surname].filter(Boolean).join(' ');
    if(!name){ alert("Please enter the pupil's name."); return; }
    const dobInput = document.getElementById('fDob').value;
    const dobValidation = validatePupilDob(dobInput);
    if(!dobValidation.ok){ alert(dobValidation.error); document.getElementById('fDob').focus(); return; }
    const dobVal = dobValidation.value || (unreadableDob && !dobInput ? student.dob : '');
    const joinedVal = document.getElementById('fJoined').value;
    if(dobValidation.value && joinedVal && dobValidation.value >= joinedVal){
      alert('Date of Birth must be earlier than the Joined School Date.');
      return;
    }
    const targetCk = document.getElementById('fClass').value;
    const targetSection = document.getElementById('fSection').value.trim().toUpperCase();
    const validSections = sectionsForClass(targetCk, {includeInactive:false}).map(sec=>sec.name);
    if(targetSection && !validSections.includes(targetSection)){
      alert('Choose a section configured for the selected class in Settings -> Classes & Sections.');
      return;
    }
    student.name = name; student.admNo = document.getElementById('fAdm').value.trim();
    student.section = targetSection;
    student.gender = document.getElementById('fGender').value;
    student.dob = dobVal; student.joinedDate = joinedVal;
    student.placeOfBirth = document.getElementById('fPob').value.trim(); student.countryOfBirth = document.getElementById('fCob').value.trim();
    student.nationality = document.getElementById('fNat').value.trim(); student.homeLanguage = document.getElementById('fLang').value.trim();
    student.guardianName = document.getElementById('fGName').value.trim(); student.guardianPhone = document.getElementById('fGPhone').value.trim();
    student.guardianAddress = document.getElementById('fGAddress').value.trim();
    student.scores = student.scores || {};
    student.optionalSubjects = Array.from(document.querySelectorAll('.fOptSubj:checked')).map(cb=>cb.value);
    const duplicate = await findEnrollmentDuplicate(student, targetCk, isNew ? null : ck, isNew ? null : idx);
    if(duplicate){
      alert(`This looks like a duplicate enrollment in ${CLASS_LABEL[duplicate.classKey].replace(/&mdash;/g,'-')} (${duplicate.reason}): ${duplicate.student.name}. Update the existing enrollment instead.`);
      return;
    }
    if(isNew){
      const targetStudents = await loadClassData(App.currentTermId, targetCk);
      targetStudents.push(student);
      App.data[App.currentTermId][targetCk] = targetStudents;
      await saveClassData(App.currentTermId, targetCk);
    } else if(targetCk !== ck){
      students.splice(idx, 1);
      await saveClassData(App.currentTermId, ck);
      const targetStudents = await loadClassData(App.currentTermId, targetCk);
      targetStudents.push(student);
      App.data[App.currentTermId][targetCk] = targetStudents;
      await saveClassData(App.currentTermId, targetCk);
      App.currentClass = targetCk;
    } else {
      await saveClassData(App.currentTermId, ck);
    }
    await syncParentRecord(student, targetCk);
    await logAction(`${isNew?'Enrolled':'Updated'} pupil ${student.name} (${CLASS_LABEL[targetCk]})`);
    closeModal(); if(onSaved) onSaved();
  };
}
function suggestAdmNo(){
  // The database guarantees this is unique across all classes.
  return `OL-${new Date().getFullYear()}-${crypto.randomUUID().slice(0,6).toUpperCase()}`;
}

function downloadEnrollmentTemplate(ck, students){
  if(typeof XLSX === 'undefined'){ alert('Excel library did not load — check your connection and try again.'); return; }
  const headers = ['First Name','Surname','Admission Number','Section','Gender (M/F)','Date of Birth (YYYY-MM-DD)','Joined School Date (YYYY-MM-DD)','Guardian Name','Guardian Phone','Guardian Address'];
  const rows = [];
  rows.push(['e.g. Chanda','e.g. Mwape','(leave blank to auto-generate)','A','M','2018-03-14','2026-01-15','Mary Mwape','0966000001','Chilenje, Lusaka']);
  Export.toExcel(headers, rows, `Enrollment_Template_${CLASS_LABEL[ck].replace(/&mdash;| /g,'_')}`, 'Enrollment');
}

function openBulkEnrollModal(ck, students, onDone){
  document.getElementById('modalCard').className = 'modal wide';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Bulk Enrollment</h3><div class="sub">${CLASS_LABEL[ck].replace(/&mdash;/g,'-')} &middot; ${currentTermName()}</div></div><button class="modal-close" id="beClose">&times;</button></div>
    <div class="modal-body">
      <div style="display:flex;gap:8px;margin-bottom:14px;">
        <button class="btn line sm" id="beDownloadBtn">Download Excel Template</button>
      </div>
      <div id="beDropZone" style="border:2px dashed var(--line);border-radius:12px;padding:32px 16px;text-align:center;cursor:pointer;background:var(--paper-soft,#faf7f0);">
        <div style="font-size:13px;font-weight:600;margin-bottom:4px;">Drag &amp; drop your completed Excel file here</div>
        <div style="font-size:11.5px;color:var(--ink-soft);">or click to browse &middot; .xlsx / .xls only</div>
        <input type="file" id="beFileInput" accept=".xlsx,.xls" style="display:none;">
      </div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('beClose').onclick = closeModal;
  document.getElementById('beDownloadBtn').onclick = ()=> downloadEnrollmentTemplate(ck, students);
  const zone = document.getElementById('beDropZone');
  const input = document.getElementById('beFileInput');
  zone.onclick = ()=> input.click();
  zone.ondragover = (e)=>{ e.preventDefault(); zone.style.borderColor = 'var(--maroon)'; };
  zone.ondragleave = ()=>{ zone.style.borderColor = 'var(--line)'; };
  zone.ondrop = (e)=>{
    e.preventDefault(); zone.style.borderColor = 'var(--line)';
    const file = e.dataTransfer.files[0];
    if(file) handleBulkEnrollmentFile(file, ck, students, onDone);
  };
  input.onchange = (e)=>{ const file = e.target.files[0]; e.target.value=''; if(file) handleBulkEnrollmentFile(file, ck, students, onDone); };
}

// Before review, give every uploaded pupil an ID that nobody in the school has.
async function assignUniqueIds(rows){
  const taken = async ids => {
    const { data, error } = await supabase.rpc('taken_pupil_ids', { ids });
    if(error) throw error;
    return new Set(data.map(id => String(id).toUpperCase()));
  };
  const used = await taken(rows.map(r => r.admNo));
  const seen = new Set();
  for(const row of rows){
    const given = row.admNo, key = given.toUpperCase();
    const exists = used.has(key);
    if(!exists && !seen.has(key) && /^OL-\d{4}-[0-9A-F]{6}$/.test(key)){ row.admNo = key; seen.add(key); continue; }
    let id;
    do { id = suggestAdmNo(); } while(seen.has(id) || (await taken([id])).size);
    seen.add(id);
    row.admNo = id;
    if(!row.autoId) row.previousAdmNo = given;
    if(exists) row.idNote = `${row.name}: ${given} already belongs to a pupil in the system. Check this is not the same child. New ID: ${id}`;
    else if(!row.autoId) row.idNote = `${row.name}: ${given} replaced with ${id}`;
  }
  rows.forEach(r => delete r.autoId);
}

async function handleBulkEnrollmentFile(file, ck, students, onDone){
  if(!/\.(xlsx|xls)$/i.test(file.name)){ alert('Please upload an Excel file (.xlsx or .xls).'); return; }
  if(typeof XLSX === 'undefined'){ alert('Excel library did not load — check your connection and try again.'); return; }
  let data;
  try{
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, {type:'array'});
    const ws = wb.Sheets[wb.SheetNames[0]];
    data = XLSX.utils.sheet_to_json(ws, {defval:''});
  }catch(err){ alert('Could not read that file. Please use the downloaded template.'); return; }
  if(!data.length){ alert('That file has no rows to import.'); return; }

  const errors = [], importRows = [];
  const seenAdmNos = new Set();
  const validSections = sectionsForClass(ck, {includeInactive:false}).map(sec=>sec.name);

  data.forEach((row, i)=>{
    const rowNum = i+2;
    const first = String(row['First Name']||'').trim();
    const surname = String(row['Surname']||'').trim();
    const name = [first,surname].filter(Boolean).join(' ');
    if(!name){ errors.push(`Row ${rowNum}: missing pupil name.`); return; }
    let admNo = String(row['Admission Number']||'').trim();
    if(admNo && admNo.toLowerCase().includes('leave blank')) admNo = '';
    const key = admNo.toUpperCase();
    if(admNo && seenAdmNos.has(key)){ errors.push(`Row ${rowNum}: admission number "${admNo}" appears more than once in this file — skipped.`); return; }
    if(admNo) seenAdmNos.add(key);
    const autoId = !admNo;
    if(autoId) admNo = suggestAdmNo();
    const gender = String(row['Gender (M/F)']||'').trim().toUpperCase().charAt(0);
    const dobValidation=validatePupilDob(row['Date of Birth (YYYY-MM-DD)']);
    if(!dobValidation.ok){ errors.push(`Row ${rowNum}: ${dobValidation.error} — skipped.`); return; }
    const dob=dobValidation.value;
    const joinedRaw=row['Joined School Date (YYYY-MM-DD)'];
    const joined=normalizeSchoolDate(joinedRaw);
    if(joinedRaw!=='' && joinedRaw!==null && joinedRaw!==undefined && !joined){ errors.push(`Row ${rowNum}: Joined School Date is not a valid date — skipped.`); return; }
    if(dob && joined && dob >= joined){ errors.push(`Row ${rowNum}: Date of Birth must be earlier than Joined School Date — skipped.`); return; }
    const section = String(row['Section']||'').trim().toUpperCase();
    if(section && !validSections.includes(section)){ errors.push(`Row ${rowNum}: section "${section}" is not configured for ${CLASS_LABEL[ck].replace(/&mdash;/g,'-')} in Settings -> Classes & Sections.`); return; }
    const guardianPhone = String(row['Guardian Phone']||'').trim();
    importRows.push({
      rowNum, serial: rowNum-1,
      id: uid(), name, admNo, autoId, section, gender: gender==='M'||gender==='F'?gender:'',
      dob, joinedDate: joined, placeOfBirth:'', countryOfBirth:'', nationality:'', homeLanguage:'', nrc:'',
      guardianName: String(row['Guardian Name']||'').trim(), guardianPhone, guardianAddress: String(row['Guardian Address']||'').trim(),
      scores:{}, teacherComment:'', headComment:'', attendance:'', conduct:'', homework:'', behaviour:''
    });
  });

  try{ await assignUniqueIds(importRows); }
  catch(e){ alert('Could not check pupil IDs against the system, so nothing was imported. ' + e.message); return; }

  showImportReviewScreen(errors, importRows, ck, students, onDone);
}

function detectDuplicateMatch(row, students){
  const given = String(row.previousAdmNo || row.admNo || '').trim().toUpperCase();
  const admMatch = given && students.find(s=> [s.admNo, s.previousAdmNo].some(v=>String(v||'').trim().toUpperCase() === given));
  if(admMatch) return { type:'Admission Number', existing: admMatch };
  const nrcMatch = row.nrc && students.find(s=> s.nrc && s.nrc.trim() === row.nrc.trim());
  if(nrcMatch) return { type:'NRC', existing: nrcMatch };
  const nameDobMatch = students.find(s=> (s.name||'').trim().toLowerCase()===row.name.trim().toLowerCase() && row.dob && normalizeSchoolDate(s.dob)===normalizeSchoolDate(row.dob));
  if(nameDobMatch) return { type:'Name + Date of Birth', existing: nameDobMatch };
  const nameMatch = students.find(s=> (s.name||'').trim().toLowerCase()===row.name.trim().toLowerCase());
  if(nameMatch) return { type:'Same name in this class', existing: nameMatch };
  const phoneMatch = row.guardianPhone && students.find(s=> s.guardianPhone && s.guardianPhone.trim()===row.guardianPhone.trim());
  if(phoneMatch) return { type:'Phone Number (possible sibling — not assumed automatically)', existing: phoneMatch };
  return null;
}

function showImportReviewScreen(errors, importRows, ck, students, onDone){
  const rowState = importRows.map(row=>{
    const dup = detectDuplicateMatch(row, students);
    return { row, dup, action: !dup ? 'import' : (dup.type.startsWith('Phone') ? 'sibling' : 'skip'), removed:false };
  });

  function paint(){
    const dupCount = rowState.filter(r=>r.dup && !r.removed).length;
    document.getElementById('modalCard').className = 'modal wide';
    document.getElementById('modalCard').innerHTML = `
      <div class="modal-head"><div><h3>Import Review &amp; Confirmation</h3><div class="sub">${importRows.length} row(s) read &middot; ${dupCount} possible duplicate(s) found &middot; ${errors.length} error(s) already excluded</div></div><button class="modal-close" id="irClose">&times;</button></div>
      <div class="modal-body">
        ${errors.length? `<div class="panel-sub">Rows skipped for errors (fix and re-upload if needed):</div><div class="empty-note" style="max-height:120px;overflow:auto;line-height:1.7;">${errors.map(e=>`&#9888;&nbsp; ${e}`).join('<br>')}</div>` : ''}
        ${importRows.some(r=>r.idNote)? `<div class="panel-sub">ID changes:</div><div class="empty-note" style="max-height:120px;overflow:auto;line-height:1.7;">${importRows.filter(r=>r.idNote).map(r=>escAttr(r.idNote)).join('<br>')}</div>` : ''}
        <div class="panel-sub" style="margin-top:${errors.length?'10px':'0'};">Review each row below. Rows matching an existing pupil default to &ldquo;Skip this row&rdquo;; change a row only if it really is a different child.</div>
        <div class="table-wrap" style="max-height:360px;"><table>
          <thead><tr><th class="sn-th">SN</th><th class="left">Name</th><th>Adm. No.</th><th class="left">Duplicate signal</th><th class="left">Action</th><th></th></tr></thead>
          <tbody>${rowState.map((r,i)=>`<tr style="${r.removed?'opacity:.4;':''}${r.dup&&!r.removed?'background:#FFF6E5;':''}">
            <td class="sn-cell">${r.row.serial}</td><td class="left">${r.row.name}</td><td class="num">${r.row.admNo}</td>
            <td class="left" style="font-size:11px;">${r.dup? `${r.dup.type} &mdash; matches <b>${r.dup.existing.name}</b>` : '&mdash;'}</td>
            <td>${r.removed? 'Removed from import' : `<select class="irAction" data-i="${i}" style="padding:5px 7px;border-radius:6px;border:1px solid var(--line);font-size:11px;">
                <option value="sibling" ${r.action==='sibling'?'selected':''}>Import as sibling (new record)</option>
                ${r.dup? `<option value="replace" ${r.action==='replace'?'selected':''}>Replace existing record</option>`:''}
                <option value="skip" ${r.action==='skip'?'selected':''}>Skip this row</option>
              </select>`}</td>
            <td>${r.removed? `<button class="btn line sm irUndo" data-i="${i}">Undo</button>` : `<button class="del-col-btn irRemove" data-i="${i}">Remove</button>`}</td>
          </tr>`).join('')}</tbody>
        </table></div>
        <div class="modal-actions">
          <button class="btn line sm" id="irCancel">Cancel</button>
          <button class="btn sm" id="irConfirm">Confirm import (${rowState.filter(r=>!r.removed && r.action!=='skip').length} pupil(s))</button>
        </div>
      </div>`;
    document.getElementById('modalBackdrop').classList.add('open');
    document.getElementById('irClose').onclick = closeModal;
    document.getElementById('irCancel').onclick = closeModal;
    document.querySelectorAll('.irAction').forEach(sel=> sel.onchange = ()=>{ rowState[+sel.dataset.i].action = sel.value; paint(); });
    document.querySelectorAll('.irRemove').forEach(btn=> btn.onclick = ()=>{ rowState[+btn.dataset.i].removed = true; paint(); });
    document.querySelectorAll('.irUndo').forEach(btn=> btn.onclick = ()=>{ rowState[+btn.dataset.i].removed = false; paint(); });
    document.getElementById('irConfirm').onclick = async ()=>{
      const toApply = rowState.filter(r=> !r.removed && r.action!=='skip');
      if(!confirm(`Import ${toApply.length} pupil record(s) into ${CLASS_LABEL[ck].replace(/&mdash;/g,'-')}? This cannot be automatically undone.`)) return;
      let added=0, replaced=0;
      toApply.forEach(r=>{
        if(r.action==='replace' && r.dup){
          const idx = students.indexOf(r.dup.existing);
          if(idx>-1){ students[idx] = { ...students[idx], ...r.row, id: students[idx].id, scores: students[idx].scores||{} }; replaced++; return; }
        }
        students.push(r.row); added++;
      });
      await saveClassData(App.currentTermId, ck);
      for(const r of toApply) await syncParentRecord(r.row, ck);
      await logAction(`Bulk enrolled ${added} new pupil(s) and replaced ${replaced} existing record(s) in ${CLASS_LABEL[ck]}`);
      closeModal();
      if(onDone) onDone();
      alert(`Import complete — ${added} added, ${replaced} replaced.`);
    };
  }
  paint();
}

async function findEnrollmentDuplicateOutsideClass(row,targetCk){
  const adm=(row.admNo||'').trim().toUpperCase();
  const name=(row.name||'').trim().toLowerCase();
  for(const classKey of academicClassKeys({includeArchived:true})){
    if(classKey===targetCk) continue;
    const roster=await loadClassData(App.currentTermId,classKey);
    for(const student of roster){
      if(row.id && student.id===row.id) return {classKey,student,reason:'same pupil ID'};
      if(adm && (student.admNo||'').trim().toUpperCase()===adm) return {classKey,student,reason:'same admission number'};
      if(name && row.dob && (student.name||'').trim().toLowerCase()===name && normalizeSchoolDate(student.dob)===normalizeSchoolDate(row.dob)) return {classKey,student,reason:'same name and date of birth'};
    }
  }
  return null;
}

function showEnrollmentInlineError(message){
  const box=document.getElementById('enrollBulkEditError');
  if(!box){ alert(message); return; }
  box.textContent=message;
  box.style.display='block';
}

async function saveEnrollmentInlineEdits(ck,students,onDone){
  const errors=[], drafts=[], configuredSections=sectionsForClass(ck,{includeInactive:false}).map(section=>section.name);
  const subjectCodes=optionalSubjectsFor(ck);
  const value=(idx,key)=>document.getElementById(`enrollEdit_${idx}_${key}`).value;
  students.forEach((student,idx)=>{
    const name=value(idx,'name').trim();
    const admNo=value(idx,'admNo').trim();
    const section=value(idx,'section').trim().toUpperCase();
    const gender=value(idx,'gender');
    const rawDob=value(idx,'dob');
    const dobCheck=validatePupilDob(rawDob);
    const rawJoined=value(idx,'joinedDate');
    const joinedDate=normalizeSchoolDate(rawJoined);
    if(!name) errors.push(`Row ${idx+1}: enter the pupil name.`);
    if(!dobCheck.ok) errors.push(`Row ${idx+1}: ${dobCheck.error}`);
    if(rawJoined && !joinedDate) errors.push(`Row ${idx+1}: enter a valid joined school date.`);
    if(dobCheck.value && joinedDate && dobCheck.value>=joinedDate) errors.push(`Row ${idx+1}: date of birth must be earlier than joined school date.`);
    if(gender && gender!=='M' && gender!=='F') errors.push(`Row ${idx+1}: choose Male or Female for gender.`);
    const originalSection=(student.section||'').trim().toUpperCase();
    if(section && section!==originalSection && !configuredSections.includes(section)) errors.push(`Row ${idx+1}: section "${section}" is not configured for this class.`);
    const dob=dobCheck.value || (student.dob && !normalizeSchoolDate(student.dob) && !rawDob ? student.dob : '');
    const joined=joinedDate || (student.joinedDate && !normalizeSchoolDate(student.joinedDate) && !rawJoined ? student.joinedDate : '');
    const optionalSubjects=subjectCodes.length ? Array.from(document.querySelectorAll(`.enroll-inline-subject-check[data-idx="${idx}"]:checked`)).map(input=>input.value) : (student.optionalSubjects||[]);
    drafts.push({...student,name,admNo,section,gender,dob,joinedDate:joined,
      placeOfBirth:value(idx,'placeOfBirth').trim(),countryOfBirth:value(idx,'countryOfBirth').trim(),nationality:value(idx,'nationality').trim(),homeLanguage:value(idx,'homeLanguage').trim(),
      guardianName:value(idx,'guardianName').trim(),guardianPhone:value(idx,'guardianPhone').trim(),guardianAddress:value(idx,'guardianAddress').trim(),optionalSubjects});
  });

  if(!errors.length){
    for(let idx=0;idx<drafts.length;idx++){
      const draft=drafts[idx], original=students[idx];
      const identityChanged=(draft.name||'').trim().toLowerCase()!==(original.name||'').trim().toLowerCase() || (draft.admNo||'').trim().toUpperCase()!==(original.admNo||'').trim().toUpperCase() || normalizeSchoolDate(draft.dob)!==normalizeSchoolDate(original.dob);
      if(!identityChanged) continue;
      for(let otherIdx=0;otherIdx<drafts.length;otherIdx++){
        if(otherIdx===idx) continue;
        const other=drafts[otherIdx];
        if(draft.admNo && other.admNo && draft.admNo.toUpperCase()===other.admNo.toUpperCase()){
          errors.push(`Row ${idx+1}: admission number duplicates ${other.name}.`); break;
        }
        if(draft.name.trim().toLowerCase()===other.name.trim().toLowerCase() && normalizeSchoolDate(draft.dob) && normalizeSchoolDate(draft.dob)===normalizeSchoolDate(other.dob)){
          errors.push(`Row ${idx+1}: name and date of birth duplicate ${other.name}.`); break;
        }
      }
      if(errors.length) continue;
      const duplicate=await findEnrollmentDuplicateOutsideClass(draft,ck);
      if(duplicate) errors.push(`Row ${idx+1}: this pupil matches ${duplicate.student.name} in ${CLASS_LABEL[duplicate.classKey].replace(/&mdash;/g,'-')} (${duplicate.reason}).`);
    }
  }
  if(errors.length){ showEnrollmentInlineError(errors.slice(0,8).join(' ')+(errors.length>8?` ${errors.length-8} more issue(s).`:'')); return; }

  const fields=['name','admNo','section','gender','dob','joinedDate','placeOfBirth','countryOfBirth','nationality','homeLanguage','guardianName','guardianPhone','guardianAddress','optionalSubjects'];
  const changedIdxs=drafts.map((draft,idx)=>fields.some(key=>!enrollmentFieldEqual(draft[key],students[idx][key]))?idx:-1).filter(idx=>idx>=0);
  if(!changedIdxs.length){
    App.enrollmentInlineEdit=false; App.enrollmentSavedMessage='No pupil details changed.';
    if(onDone) await onDone();
    return;
  }
  const previous=App.data[App.currentTermId][ck];
  App.data[App.currentTermId][ck]=drafts;
  try{
    await saveClassData(App.currentTermId,ck);
  }catch(error){
    App.data[App.currentTermId][ck]=previous;
    showEnrollmentInlineError('The pupil changes could not be saved. Check the connection and try again.');
    return;
  }
  let guardianSyncFailures=0;
  for(const idx of changedIdxs){
    try{ await syncParentRecord(drafts[idx],ck); }catch(error){ guardianSyncFailures++; }
  }
  try{ await logAction(`Bulk edited ${changedIdxs.length} pupil(s) in ${CLASS_LABEL[ck]}`); }catch(error){}
  App.enrollmentInlineEdit=false;
  App.enrollmentSavedMessage=`Saved details for ${changedIdxs.length} pupil(s).${guardianSyncFailures?` ${guardianSyncFailures} guardian contact update(s) could not be synced.`:''}`;
  if(onDone) await onDone();
}
