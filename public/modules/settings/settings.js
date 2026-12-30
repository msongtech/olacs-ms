let settingsTab = 'school';
async function renderSettings(){
  const main = document.getElementById('mainArea');
  const tabs = [
    {k:'school', l:'School Info'}, {k:'reportcard', l:'Report Card'},
    {k:'academicyears', l:'Academic Years'}, {k:'terms', l:'Terms'},
    {k:'classesmgmt', l:'Classes'}, {k:'subjectsmgmt', l:'Subjects'},
    {k:'grading', l:'Grading System'}, {k:'feedefaults', l:'Default Fee Structures'}, {k:'roles', l:'User Roles & Permissions'},
    {k:'accounts', l:'User Accounts'},
    {k:'backup', l:'Backup & Restore'}, {k:'storage', l:'Document Storage'}, {k:'logs', l:'System Logs'}, {k:'deletereasons', l:'Delete Reasons'}, {k:'sections', l:'School Sections'},
    {k:'parentnotifications', l:'Parent Notifications'},
    {k:'appearance', l:'Theme & Appearance'}, {k:'developer', l:'Developer Settings'}
  ].filter(t=> (t.k!=='roles' && t.k!=='accounts') || (App.session && ['Developer','Super Administrator','Administrator'].includes(App.session.role)))
   .filter(t=> t.k!=='feedefaults' || canEditFinance())
   .filter(t=> !['appearance','parentnotifications'].includes(t.k) || (App.session && ['Developer','Super Administrator','Administrator'].includes(App.session.role)));
  main.innerHTML = `
    <div class="page-head"><div><h1>Settings</h1><div class="meta">School administration configuration center</div></div></div>
    <div class="settings-tabs">${tabs.map(t=>`<div class="settings-tab ${settingsTab===t.k?'active':''}" data-stab="${t.k}">${t.l}</div>`).join('')}</div>
    <div id="settingsBody"></div>
  `;
  document.querySelectorAll('[data-stab]').forEach(el=> el.addEventListener('click', ()=>{ settingsTab = el.dataset.stab; renderSettings(); }));
  const body = document.getElementById('settingsBody');

  if(settingsTab==='school') return renderSettingsSchool(body);
  if(settingsTab==='reportcard') return renderSettingsReportCard(body);
  if(settingsTab==='academicyears') return renderSettingsAcademicYears(body);
  if(settingsTab==='terms') return renderSettingsTerms(body);
  if(settingsTab==='classesmgmt') return renderSettingsClasses(body);
  if(settingsTab==='subjectsmgmt') return renderSettingsSubjects(body);
  if(settingsTab==='grading'){ await renderSettingsGrading(body); return renderCustomGrading(body); }
  if(settingsTab==='feedefaults') return renderSettingsFeeDefaults(body);
  if(settingsTab==='roles') return renderSettingsRoles(body);
  if(settingsTab==='accounts') return renderSettingsAccounts(body);
  if(settingsTab==='backup') return renderBackupCentre(body);
  if(settingsTab==='storage') return renderFileStore(body);
  if(settingsTab==='sections') return renderSectionSettings(body);
  if(settingsTab==='deletereasons') return renderDeleteReasons(body);
  if(settingsTab==='logs') return renderSettingsLogs(body);
  if(settingsTab==='parentnotifications') return renderSettingsParentNotifications(body);
  if(settingsTab==='appearance') return renderSettingsAppearance(body);
  if(settingsTab==='developer') return renderSettingsDeveloper(body);
}

function readImgToPreview(e, previewId){
  const file = e.target.files[0]; if(!file) return;
  const reader = new FileReader();
  reader.onload = ()=> document.getElementById(previewId).src = reader.result;
  reader.readAsDataURL(file);
}

/* ---- School Info ---- */
function renderSettingsSchool(body){
  body.innerHTML = `
    <div class="panel">
      <h2>School information</h2>
      <div class="field-grid">
        <div class="field"><label>School name</label><input id="stSchoolName" value="${escAttr(SETTINGS.schoolName)}"></div>
        <div class="field"><label>Motto / subtitle</label><input id="stMotto" value="${escAttr(SETTINGS.motto)}"></div>
        <div class="field"><label>Address</label><input id="stAddress" value="${escAttr(SETTINGS.address)}"></div>
        <div class="field"><label>Phone</label><input id="stPhone" value="${escAttr(SETTINGS.phone)}"></div>
        <div class="field"><label>Email</label><input id="stEmail" value="${escAttr(SETTINGS.email)}"></div>
        <div class="field"><label>Website</label><input id="stWebsite" value="${escAttr(SETTINGS.website)}"></div>
      </div>
      <div class="field" style="margin-bottom:14px;">
        <label>School logo</label>
        <div class="img-upload-row"><img class="img-preview" id="logoPreview" src="${SETTINGS.logoDataUrl||''}"><input type="file" accept="image/*" id="logoInput"></div>
      </div>
      <div class="modal-actions"><button class="btn sm" id="saveSchoolBtn">Save</button></div>
    </div>`;
  optionalChangeTarget('logoInput').onchange = e=> readImgToPreview(e, 'logoPreview');
  document.getElementById('saveSchoolBtn').onclick = async ()=>{
    SETTINGS.schoolName = document.getElementById('stSchoolName').value;
    SETTINGS.motto = document.getElementById('stMotto').value;
    SETTINGS.address = document.getElementById('stAddress').value;
    SETTINGS.phone = document.getElementById('stPhone').value;
    SETTINGS.email = document.getElementById('stEmail').value;
    SETTINGS.website = document.getElementById('stWebsite').value;
    SETTINGS.logoDataUrl = document.getElementById('logoPreview').src.startsWith('data:') ? document.getElementById('logoPreview').src : SETTINGS.logoDataUrl;
    await DB.set('settings', SETTINGS); applyTheme(); await logAction('Updated school information');
    alert('Saved.');
  };
}

/* ---- Report Card ---- */
function renderSettingsReportCard(body){
  body.innerHTML = `
    <div class="panel">
      <h2>Report card settings</h2>
      <div class="field-grid">
        <div class="field"><label>Report header (optional line)</label><input id="rcHeader" value="${escAttr(SETTINGS.reportHeader)}"></div>
        <div class="field"><label>Report footer (optional line)</label><input id="rcFooter" value="${escAttr(SETTINGS.reportFooter)}"></div>
        <div class="field"><label>Principal's name</label><input id="rcPrincipal" value="${escAttr(SETTINGS.principalName)}"></div>
        <div class="field"><label>Head teacher's name</label><input id="rcHead" value="${escAttr(SETTINGS.headTeacherName)}"></div>
      </div>
      <div class="field-grid">
        <div class="field"><label>Signature image</label><div class="img-upload-row"><img class="img-preview" id="sigPreview" src="${SETTINGS.signatureImg||''}"><input type="file" accept="image/*" id="sigInput"></div></div>
        <div class="field"><label>Stamp image</label><div class="img-upload-row"><img class="img-preview" id="stampPreview" src="${SETTINGS.stampImg||''}"><input type="file" accept="image/*" id="stampInput"></div></div>
      </div>
      <div class="modal-actions"><button class="btn sm" id="saveRcBtn">Save</button></div>
    </div>`;
  optionalChangeTarget('sigInput').onchange = e=> readImgToPreview(e,'sigPreview');
  optionalChangeTarget('stampInput').onchange = e=> readImgToPreview(e,'stampPreview');
  document.getElementById('saveRcBtn').onclick = async ()=>{
    SETTINGS.reportHeader = document.getElementById('rcHeader').value;
    SETTINGS.reportFooter = document.getElementById('rcFooter').value;
    SETTINGS.principalName = document.getElementById('rcPrincipal').value;
    SETTINGS.headTeacherName = document.getElementById('rcHead').value;
    const sig = document.getElementById('sigPreview').src, stamp = document.getElementById('stampPreview').src;
    if(sig.startsWith('data:')) SETTINGS.signatureImg = sig;
    if(stamp.startsWith('data:')) SETTINGS.stampImg = stamp;
    await DB.set('settings', SETTINGS); await logAction('Updated report card settings');
    alert('Saved.');
  };
}

/* ---- Academic Years ---- */
function renderSettingsAcademicYears(body){
  const years = SETTINGS.academicYears || [];
  body.innerHTML = `
    <div class="panel">
      <h2>Academic year management</h2>
      <div class="panel-sub">The active year is used as the default label for new terms.</div>
      <div class="table-wrap"><table>
        <thead><tr><th class="sn-th">SN</th><th class="left">Year</th><th>Status</th><th></th></tr></thead>
        <tbody>${years.map((y,i)=>`<tr><td class="sn-cell">${i+1}</td><td class="name-cell">${y.name}</td>
          <td><span class="badge grade-${y.status==='active'?'A':'dash'}">${y.status}</span></td>
          <td>
            ${y.status!=='active'? `<button class="edit-col-btn" data-activate="${y.id}">Activate</button>`:''}
            <button class="edit-col-btn" data-archive="${y.id}">${y.status==='archived'?'Unarchive':'Archive'}</button>
            <button class="del-col-btn" data-delyear="${y.id}">Delete</button>
          </td></tr>`).join('') || `<tr><td colspan="4" style="text-align:center;padding:16px;color:var(--ink-soft);">No academic years yet.</td></tr>`}</tbody>
      </table></div>
      <div style="display:flex;gap:8px;margin-top:12px;">
        <input type="text" id="newYearInput" placeholder="e.g. 2027" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;max-width:160px;">
        <button class="btn sm" id="addYearBtn">+ Add academic year</button>
      </div>
    </div>`;
  document.getElementById('addYearBtn').onclick = async ()=>{
    const name = document.getElementById('newYearInput').value.trim(); if(!name) return;
    SETTINGS.academicYears.push({id:'ay_'+Date.now(), name, status:'inactive'});
    await DB.set('settings', SETTINGS); await logAction(`Added academic year ${name}`);
    renderSettings();
  };
  document.querySelectorAll('[data-activate]').forEach(btn=> btn.addEventListener('click', async ()=>{
    SETTINGS.academicYears.forEach(y=> y.status = (y.id===btn.dataset.activate)?'active':(y.status==='active'?'inactive':y.status));
    const active = SETTINGS.academicYears.find(y=>y.id===btn.dataset.activate);
    if(active) SETTINGS.academicYear = active.name;
    await DB.set('settings', SETTINGS); applyTheme(); await logAction(`Activated academic year ${active?active.name:''}`);
    renderSettings();
  }));
  document.querySelectorAll('[data-archive]').forEach(btn=> btn.addEventListener('click', async ()=>{
    const y = SETTINGS.academicYears.find(y=>y.id===btn.dataset.archive);
    if(y) y.status = y.status==='archived' ? 'inactive' : 'archived';
    await DB.set('settings', SETTINGS); renderSettings();
  }));
  document.querySelectorAll('[data-delyear]').forEach(btn=> btn.addEventListener('click', async ()=>{
    if(!confirm('Delete this academic year record? This does not delete any term data.')) return;
    SETTINGS.academicYears = SETTINGS.academicYears.filter(y=>y.id!==btn.dataset.delyear);
    await DB.set('settings', SETTINGS); renderSettings();
  }));
}

/* ---- Terms ---- */
function renderSettingsTerms(body){
  body.innerHTML = `
    <div class="panel">
      <h2>Term management</h2>
      <div class="panel-sub">Each term keeps its own pupils, scores, comments and report cards. Switching or archiving a term never edits another term's data.</div>
      <div class="table-wrap"><table>
        <thead><tr><th class="sn-th">SN</th><th class="left">Term name</th><th>Created</th><th>Status</th><th></th></tr></thead>
        <tbody>${App.terms.map((t,i)=>`<tr><td class="sn-cell">${i+1}</td><td class="name-cell">${t.name}</td>
          <td class="num">${new Date(t.createdAt).toLocaleDateString()}</td>
          <td>${t.id===App.currentTermId? '<span class="badge grade-A">Active</span>':(t.archived? '<span class="badge grade-dash">Archived</span>':'<span class="badge grade-Bplus">Inactive</span>')}</td>
          <td>
            <button class="edit-col-btn" data-editterm="${t.id}">Rename</button>
            ${t.id!==App.currentTermId? `<button class="edit-col-btn" data-activateterm="${t.id}">Activate</button>`:''}
            ${t.id!==App.currentTermId? `<button class="edit-col-btn" data-archiveterm="${t.id}">${t.archived?'Unarchive':'Archive'}</button>`:''}
            ${t.id!==App.currentTermId? `<button class="del-col-btn" data-delterm="${t.id}">Delete</button>`:''}
          </td></tr>`).join('')}</tbody>
      </table></div>
      <div class="modal-actions" style="margin-top:12px;"><button class="btn sm" id="addTermBtn2">+ Add new term</button></div>
    </div>`;
  document.getElementById('addTermBtn2').onclick = async ()=>{ await addTerm(); renderSettings(); };
  document.querySelectorAll('[data-editterm]').forEach(btn=> btn.addEventListener('click', async ()=>{
    const t = App.terms.find(t=>t.id===btn.dataset.editterm);
    const name = prompt('Rename term:', t.name); if(!name) return;
    t.name = name.trim();
    await DB.set('db:meta', {terms:App.terms, currentTermId:App.currentTermId});
    buildSidebar(); renderSettings();
  }));
  document.querySelectorAll('[data-activateterm]').forEach(btn=> btn.addEventListener('click', async ()=>{
    App.currentTermId = btn.dataset.activateterm;
    await DB.set('db:meta', {terms:App.terms, currentTermId:App.currentTermId});
    buildSidebar(); renderSettings();
  }));
  document.querySelectorAll('[data-archiveterm]').forEach(btn=> btn.addEventListener('click', async ()=>{
    const t = App.terms.find(t=>t.id===btn.dataset.archiveterm);
    t.archived = !t.archived;
    await DB.set('db:meta', {terms:App.terms, currentTermId:App.currentTermId});
    renderSettings();
  }));
  document.querySelectorAll('[data-delterm]').forEach(btn=> btn.addEventListener('click', async ()=>{
    if(!confirm('Delete this term? Its pupil records will remain in storage but the term will no longer be listed.')) return;
    App.terms = App.terms.filter(t=>t.id!==btn.dataset.delterm);
    await DB.set('db:meta', {terms:App.terms, currentTermId:App.currentTermId});
    await logAction('Deleted a term');
    buildSidebar(); renderSettings();
  }));
}

/* ---- Classes ---- */
async function renderSettingsClasses(body){
  normalizeAcademicLifecycleSettings();
  const archived = SETTINGS.archivedClasses || [];
  const canEdit = canManageSections();
  const classKeys = Array.from(new Set(ALL_CLASS_ORDER));
  const customKeys = new Set((SETTINGS.customClasses || []).map(c=>c.key));
  body.innerHTML = `
    <div class="panel">
      <h2>Classes &amp; Sections</h2>
      <div class="panel-sub">Classes and sections are managed here, then used by Enrollment, Exams, Reports and School Intelligence. Sections are unique inside a class; the same section name can still exist under another class.</div>
      <div class="table-wrap"><table>
        <thead><tr><th class="sn-th">SN</th><th class="left">Class</th><th>Type</th><th>Sections</th><th>Status</th><th></th></tr></thead>
        <tbody>${classKeys.map((ck,i)=>`<tr><td class="sn-cell">${i+1}</td><td class="name-cell">${examEsc(classLabel(ck))}</td>
          <td class="num">${customKeys.has(ck)?'Custom':MOCK_ORDER.includes(ck)?'Grade 7 Exams':'Core'}</td>
          <td class="num">${sectionsForClass(ck, {includeInactive:true}).length}</td>
          <td>${archived.includes(ck)? '<span class="badge grade-dash">Archived</span>':'<span class="badge grade-A">Active</span>'}</td>
          <td>${canEdit? `<button class="edit-col-btn" data-editclass="${ck}">Edit</button> <button class="edit-col-btn" data-archclass="${ck}">${archived.includes(ck)?'Unarchive':'Archive'}</button>${customKeys.has(ck)?` <button class="del-col-btn" data-delcustom="${ck}">Remove</button>`:''}` : ''}</td></tr>`).join('')}</tbody>
      </table></div>
      ${canEdit? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
        <input type="text" id="newClassName" placeholder="e.g. Grade 8" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;max-width:200px;">
        <button class="btn sm" id="addClassBtn">+ Add custom class</button>
      </div>` : `<div class="empty-note">Class and section configuration is restricted to Developer, Super Administrator and Administrator accounts.</div>`}
    </div>`;
  if(canEdit){
    document.querySelectorAll('[data-editclass]').forEach(btn=> btn.addEventListener('click', async ()=>{
      const ck = btn.dataset.editclass;
      const label = prompt('Class name:', classLabel(ck));
      if(!label || !label.trim()) return;
      SETTINGS.classLabels = SETTINGS.classLabels || {};
      SETTINGS.classLabels[ck] = label.trim();
      const custom = (SETTINGS.customClasses || []).find(c=>c.key === ck);
      if(custom) custom.label = label.trim();
      CLASS_LABEL[ck] = label.trim();
      await DB.set('settings', SETTINGS);
      await logAction(`Updated class label for ${ck}`);
      renderSettings();
    }));
    document.querySelectorAll('[data-archclass]').forEach(btn=> btn.addEventListener('click', async ()=>{
      const ck = btn.dataset.archclass;
      SETTINGS.archivedClasses = SETTINGS.archivedClasses || [];
      if(SETTINGS.archivedClasses.includes(ck)) SETTINGS.archivedClasses = SETTINGS.archivedClasses.filter(x=>x!==ck);
      else SETTINGS.archivedClasses.push(ck);
      await DB.set('settings', SETTINGS); await logAction(`${SETTINGS.archivedClasses.includes(ck)?'Archived':'Unarchived'} class ${classLabel(ck)}`);
      renderSettings();
    }));
    document.getElementById('addClassBtn').onclick = async ()=>{
      const label = document.getElementById('newClassName').value.trim(); if(!label) return;
      const key = safeKey(label);
      SETTINGS.customClasses = SETTINGS.customClasses || [];
      if(SETTINGS.customClasses.some(c=>c.key===key) || ALL_CLASS_ORDER.includes(key)){ alert('That class already exists.'); return; }
      SETTINGS.customClasses.push({key, label});
      CLASS_LABEL[key] = label; DEFAULT_CLASS_SUBJECTS[key] = []; CLASS_SUBJECTS[key] = [];
      ALL_CLASS_ORDER.push(key); CLASS_ORDER.push(key);
      SETTINGS.classSections = SETTINGS.classSections || {};
      SETTINGS.classSections[key] = SETTINGS.classSections[key] || [];
      await DB.set('settings', SETTINGS); await DB.set('classSubjects', CLASS_SUBJECTS);
      await logAction(`Added custom class ${label}`);
      renderSettings();
    };
    document.querySelectorAll('[data-delcustom]').forEach(btn=> btn.addEventListener('click', async ()=>{
      const key = btn.dataset.delcustom;
      const count = await countClassPupils(key);
      if(count){
        alert(`${classLabel(key)} contains ${count} pupil enrollment record(s). Archive the class instead of removing it, or move those pupils first.`);
        return;
      }
      if(!confirm(`Remove custom class "${classLabel(key)}"?`)) return;
      SETTINGS.customClasses = (SETTINGS.customClasses||[]).filter(c=>c.key!==key);
      SETTINGS.classSections = SETTINGS.classSections || {};
      delete SETTINGS.classSections[key];
      await DB.set('settings', SETTINGS);
      await logAction(`Removed custom class ${classLabel(key)}`);
      renderSettings();
    }));
  }
  await renderSectionsPanel(body, classKeys);
}

function canManageSections(){ return !!(App.session && ['Developer','Super Administrator','Administrator'].includes(App.session.role)); }

async function countClassPupils(ck){
  let count = 0;
  for(const term of App.terms || []) count += (await loadClassData(term.id, ck)).length;
  return count;
}

async function countSectionPupils(ck, sectionName){
  let count = 0;
  for(const term of App.terms || []){
    const students = await loadClassData(term.id, ck);
    count += students.filter(s=>(s.section || '') === sectionName).length;
  }
  return count;
}

async function renderSectionsPanel(body, classKeys){
  const canManage = canManageSections();
  const teachers = await syncTeacherAccountsToRoster();
  const sectionTeachers = await DB.get('sectionTeachers', {});
  App.settingsSectionClass = classKeys.includes(App.settingsSectionClass) ? App.settingsSectionClass : classKeys[0];
  const ck = App.settingsSectionClass;
  const sections = sectionsForClass(ck, {includeInactive:true});
  const usage = {};
  for(const sec of sections) usage[sec.name] = await countSectionPupils(ck, sec.name);
  const panel = document.createElement('div');
  panel.className = 'panel';
  panel.innerHTML = `
    <h2>Sections for Selected Class</h2>
    <div class="panel-sub">Choose a class, then add, rename, deactivate or assign section teachers. Deleting is blocked while pupils are still attached to that section.</div>
    <div class="field-grid">
      <div class="field"><label>Class</label><select id="sectionClassSelect">${classKeys.map(k=>`<option value="${k}" ${k===ck?'selected':''}>${examEsc(classLabel(k))}</option>`).join('')}</select></div>
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th class="sn-th">SN</th><th class="left">Section</th><th>Pupils</th><th>Status</th><th class="left">Section teacher</th><th></th></tr></thead>
      <tbody>${sections.map((sec,i)=>`<tr><td class="sn-cell">${i+1}</td><td class="name-cell">${examEsc(sec.name)}</td>
        <td class="num">${usage[sec.name] || 0}</td>
        <td><span class="badge grade-${sec.status==='inactive'?'dash':'A'}">${sec.status==='inactive'?'Inactive':'Active'}</span></td>
        <td class="left">${canManage? `<select data-sectionteacher="${escAttr(sec.name)}"><option value="">Unassigned</option>${teachers.map(t=>`<option value="${escAttr(t.name)}" ${sectionTeachers[ck+'::'+sec.name]===t.name?'selected':''}>${examEsc(t.name)}</option>`).join('')}</select>` : examEsc(sectionTeachers[ck+'::'+sec.name] || '-')}</td>
        <td>${canManage? `<button class="edit-col-btn" data-editsec="${escAttr(sec.name)}">Rename</button> <button class="edit-col-btn" data-togglesec="${escAttr(sec.name)}">${sec.status==='inactive'?'Activate':'Deactivate'}</button> <button class="del-col-btn" data-delsec="${escAttr(sec.name)}">Delete</button>` : ''}</td></tr>`).join('') || `<tr><td colspan="6" style="text-align:center;padding:16px;color:var(--ink-soft);">No sections configured for this class yet.</td></tr>`}</tbody>
    </table></div>
    ${canManage? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
      <input type="text" id="newSectionName" placeholder="e.g. A, Blue, Green" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;max-width:200px;text-transform:uppercase;">
      <button class="btn sm" id="addSectionBtn">+ Add section</button>
      <button class="btn line sm" id="saveSectionTeachersBtn">Save section teachers</button>
    </div>` : ''}`;
  body.appendChild(panel);
  optionalChangeTarget('sectionClassSelect').onchange = e=>{ App.settingsSectionClass = e.target.value; renderSettings(); };
  if(!canManage) return;

  document.getElementById('addSectionBtn').onclick = async ()=>{
    const name = normalizeSectionName(document.getElementById('newSectionName').value);
    if(!name) return;
    SETTINGS.classSections = SETTINGS.classSections || {};
    const list = sectionsForClass(ck, {includeInactive:true});
    if(list.some(sec=>sec.name === name)){ alert('That section already exists in this class.'); return; }
    SETTINGS.classSections[ck] = list.concat([{id:sectionIdFor(ck, name), name, status:'active', teacher:''}]);
    await DB.set('settings', SETTINGS);
    await logAction(`Added section ${name} to ${classLabel(ck)}`);
    renderSettings();
  };
  document.getElementById('saveSectionTeachersBtn').onclick = async ()=>{
    document.querySelectorAll('[data-sectionteacher]').forEach(sel=>{
      const key = ck + '::' + sel.dataset.sectionteacher;
      if(sel.value) sectionTeachers[key] = sel.value; else delete sectionTeachers[key];
    });
    await DB.set('sectionTeachers', sectionTeachers);
    await logAction(`Updated section teachers for ${classLabel(ck)}`);
    alert('Saved.');
  };
  document.querySelectorAll('[data-togglesec]').forEach(btn=> btn.addEventListener('click', async ()=>{
    const name = btn.dataset.togglesec;
    const list = sectionsForClass(ck, {includeInactive:true});
    const sec = list.find(s=>s.name === name);
    if(!sec) return;
    sec.status = sec.status === 'inactive' ? 'active' : 'inactive';
    SETTINGS.classSections[ck] = list;
    await DB.set('settings', SETTINGS);
    await logAction(`${sec.status === 'inactive' ? 'Deactivated' : 'Activated'} section ${name} in ${classLabel(ck)}`);
    renderSettings();
  }));
  document.querySelectorAll('[data-delsec]').forEach(btn=> btn.addEventListener('click', async ()=>{
    const name = btn.dataset.delsec;
    const count = await countSectionPupils(ck, name);
    if(count){
      alert(`This section contains ${count} pupil enrollment record(s). Reassign these pupils to another section before deleting it. You can deactivate the section instead.`);
      return;
    }
    if(!confirm(`Delete section "${name}" from ${classLabel(ck)}?`)) return;
    SETTINGS.classSections[ck] = sectionsForClass(ck, {includeInactive:true}).filter(sec=>sec.name !== name);
    delete sectionTeachers[ck+'::'+name];
    await DB.set('settings', SETTINGS);
    await DB.set('sectionTeachers', sectionTeachers);
    await logAction(`Deleted section ${name} from ${classLabel(ck)}`);
    renderSettings();
  }));
  document.querySelectorAll('[data-editsec]').forEach(btn=> btn.addEventListener('click', async ()=>{
    const oldName = btn.dataset.editsec;
    const newName = normalizeSectionName(prompt('Rename section:', oldName));
    if(!newName || newName === oldName) return;
    const list = sectionsForClass(ck, {includeInactive:true});
    if(list.some(sec=>sec.name === newName)){ alert('That section name is already in use for this class.'); return; }
    await propagateSectionChange(ck, oldName, newName);
    const sec = list.find(s=>s.name === oldName);
    if(sec){ sec.name = newName; sec.id = sectionIdFor(ck, newName); }
    const oldKey = ck + '::' + oldName, newKey = ck + '::' + newName;
    if(sectionTeachers[oldKey]){ sectionTeachers[newKey] = sectionTeachers[oldKey]; delete sectionTeachers[oldKey]; }
    SETTINGS.classSections[ck] = list;
    await DB.set('settings', SETTINGS);
    await DB.set('sectionTeachers', sectionTeachers);
    await logAction(`Renamed ${classLabel(ck)} section ${oldName} to ${newName}`);
    renderSettings();
  }));
}

async function propagateSectionChange(ck, oldName, newName){
  for(const term of App.terms || []){
    const students = await loadClassData(term.id, ck);
    let changed = false;
    students.forEach(s=>{ if((s.section||'')===oldName){ s.section = newName; changed = true; } });
    if(changed) await DB.set(`students:${term.id}:${ck}`, students);
  }
}

/* ---- Subjects (settings overview + link to per-class editor) ---- */
function renderSettingsSubjects(body){
  body.innerHTML = `
    <div class="panel">
      <h2>Subject management</h2>
      <div class="panel-sub">Subjects are configured per class. Open the full Subjects page to add, remove, enable/disable, or reorder subjects for any class.</div>
      <div class="table-wrap"><table>
        <thead><tr><th class="sn-th">SN</th><th class="left">Class</th><th>Active subjects</th><th></th></tr></thead>
        <tbody>${ALL_CLASS_ORDER.map((ck,i)=>`<tr><td class="sn-cell">${i+1}</td><td class="name-cell">${CLASS_LABEL[ck].replace(/&mdash;/g,'-')}</td>
          <td class="num">${subjectsFor(ck).length}</td>
          <td><button class="edit-col-btn" data-opensubj="${ck}">Manage subjects</button></td></tr>`).join('')}</tbody>
      </table></div>
    </div>`;
  document.querySelectorAll('[data-opensubj]').forEach(btn=> btn.addEventListener('click', ()=>{ App.currentClass = btn.dataset.opensubj; goPage('subjects'); }));
}

/* ---- Grading System ---- */
function renderSettingsGrading(body){
  const groups = SETTINGS.gradingGroups;
  function scaleRows(groupKey){
    return groups[groupKey].scale.map((b,i)=>`<div class="color-row" style="margin-bottom:6px;" data-gi="${i}">
      <input type="text" value="${b.label}" data-gfield="label" style="width:55px;padding:6px 8px;border:1px solid var(--line);border-radius:6px;">
      <input type="number" value="${b.min}" data-gfield="min" style="width:60px;padding:6px 8px;border:1px solid var(--line);border-radius:6px;"> % and above &mdash;
      <input type="text" value="${b.remark||''}" data-gfield="remark" placeholder="Remark" style="width:120px;padding:6px 8px;border:1px solid var(--line);border-radius:6px;">
    </div>`).join('');
  }
  body.innerHTML = `
    <div class="panel">
      <h2>Grading system &mdash; Lower Section</h2>
      <div class="panel-sub">Default for Nursery and Grades 1–3.</div>
      <div class="field-grid">
        <div class="field"><label>Maximum score per Mid/End field</label><input type="number" id="lowerMax" value="${groups.lower.maxScore}"></div>
        <div class="field"><label>Pass mark (%)</label><input type="number" id="lowerPass" value="${groups.lower.passMark}"></div>
      </div>
      <div class="panel-sub">Grade boundaries &amp; remarks (percentage-based, so they apply however the maximum score is set):</div>
      <div id="lowerScaleRows">${scaleRows('lower')}</div>
      <div class="modal-actions"><button class="btn sm" id="saveLowerBtn">Save lower section</button></div>
    </div>
    <div class="panel">
      <h2>Grading system &mdash; Upper Section</h2>
      <div class="panel-sub">Default for Grades 4–7 and the Grade 7 mocks (best six).</div>
      <div class="field-grid">
        <div class="field"><label>Maximum score per Mid/End field</label><input type="number" id="upperMax" value="${groups.upper.maxScore}"></div>
        <div class="field"><label>Pass mark (%)</label><input type="number" id="upperPass" value="${groups.upper.passMark}"></div>
      </div>
      <div class="panel-sub">Grade boundaries &amp; remarks:</div>
      <div id="upperScaleRows">${scaleRows('upper')}</div>
      <div class="modal-actions"><button class="btn sm" id="saveUpperBtn">Save upper section</button></div>
    </div>
  `;
  function collectScale(containerId){
    return Array.from(document.querySelectorAll(`#${containerId} [data-gi]`)).map(r=>({
      label: r.querySelector('[data-gfield="label"]').value,
      min: parseFloat(r.querySelector('[data-gfield="min"]').value)||0,
      remark: r.querySelector('[data-gfield="remark"]').value,
      cls: r.querySelector('[data-gfield="label"]').value.replace('+','plus')
    })).sort((a,b)=>b.min-a.min);
  }
  document.getElementById('saveLowerBtn').onclick = async ()=>{
    groups.lower.maxScore = parseFloat(document.getElementById('lowerMax').value)||100;
    groups.lower.passMark = parseFloat(document.getElementById('lowerPass').value)||40;
    groups.lower.scale = collectScale('lowerScaleRows');
    await DB.set('settings', SETTINGS); await logAction('Updated lower-section grading system');
    alert('Saved. Existing scores are re-graded automatically wherever they are shown.');
  };
  document.getElementById('saveUpperBtn').onclick = async ()=>{
    groups.upper.maxScore = parseFloat(document.getElementById('upperMax').value)||150;
    groups.upper.passMark = parseFloat(document.getElementById('upperPass').value)||40;
    groups.upper.scale = collectScale('upperScaleRows');
    await DB.set('settings', SETTINGS); await logAction('Updated upper-section grading system');
    alert('Saved. Existing scores, Best Six totals and percentages are re-graded automatically.');
  };
}

/* ---- Default Fee Structures (Nursery / Primary — restricted to finance-editing roles) ---- */
function renderSettingsFeeDefaults(body){
  if(!canEditFinance()){
    body.innerHTML = `<div class="empty-note">This section is restricted to Super Administrator, Developer, Administrator, Accountant and Bursar roles.</div>`;
    return;
  }
  ensureDefaultFeeStructures();
  const defaults = SETTINGS.defaultFeeStructures;
  function sectionPanel(section, title, blurb, classList){
    const list = defaults[section];
    const total = list.reduce((a,f)=>a+(+f.amount||0),0);
    return `
    <div class="panel">
      <h2>${title}</h2>
      <div class="panel-sub">${blurb} Applies to: ${classList.map(ck=>CLASS_LABEL[ck]).join(', ')}.</div>
      <div class="table-wrap"><table>
        <thead><tr><th class="sn-th">SN</th><th class="left">Category</th><th>Amount (K)</th><th></th></tr></thead>
        <tbody>${list.map((f,i)=>`<tr><td class="sn-cell">${i+1}</td><td class="left">${f.category}</td><td class="num">${(+f.amount).toLocaleString()}</td>
          <td><button class="del-col-btn" data-delfd="${section}::${f.id}">Remove</button></td></tr>`).join('') || `<tr><td colspan="4" style="text-align:center;padding:16px;color:var(--ink-soft);">No default categories set yet.</td></tr>`}</tbody>
        <tfoot><tr style="font-weight:700;background:#F3E9D3;"><td></td><td class="left">Total per pupil</td><td class="num">K ${total.toLocaleString()}</td><td></td></tr></tfoot>
      </table></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
        <select id="fd_${section}_cat" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;">
          <option>Tuition</option><option>Boarding</option><option>Transport</option><option>Examination</option>
          <option>Uniform</option><option>Books</option><option>PTA</option><option>Other</option>
        </select>
        <input type="number" id="fd_${section}_amt" placeholder="Amount (K)" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;width:150px;">
        <button class="btn sm" data-addfd="${section}">+ Add category</button>
      </div>
    </div>`;
  }
  body.innerHTML = `
    <div class="empty-note">&#8505;&nbsp; These are templates only &mdash; they don't change any class's fee structure by themselves. Apply a default to a class from Financial Department &rarr; Fee Structure (the "Apply Default" button appears when a Nursery or Primary class is selected), which can then be edited/overridden per class as needed.</div>
    ${sectionPanel('nursery', 'Nursery Section defaults', 'Default fee categories for Baby Class, Middle Class and Reception.', NURSERY_FEE_CLASSES)}
    ${sectionPanel('primary', 'Primary Section defaults', 'Default fee categories for Grade 1 through Grade 7.', PRIMARY_FEE_CLASSES)}
  `;
  document.querySelectorAll('[data-addfd]').forEach(btn=> btn.addEventListener('click', async ()=>{
    const section = btn.dataset.addfd;
    const category = document.getElementById(`fd_${section}_cat`).value;
    const amount = +document.getElementById(`fd_${section}_amt`).value;
    if(!amount){ alert('Enter an amount.'); return; }
    defaults[section].push({ id: uid(), category, amount });
    await DB.set('settings', SETTINGS);
    await logAction(`Added ${category} (K ${amount}) to ${feeSectionLabel(section)} default fee structure`);
    renderSettings();
  }));
  document.querySelectorAll('[data-delfd]').forEach(btn=> btn.addEventListener('click', async ()=>{
    const [section, id] = btn.dataset.delfd.split('::');
    defaults[section] = defaults[section].filter(f=>f.id!==id);
    await DB.set('settings', SETTINGS);
    renderSettings();
  }));
}

/* ---- Roles & Permissions (Developer / Super Admin only) ---- */
function renderSettingsRoles(body){
  if(!App.session || !['Developer','Super Administrator'].includes(App.session.role)){
    body.innerHTML = `<div class="empty-note">This section is restricted to Developer and Super Administrator roles.</div>`;
    return;
  }
  const roleMenu = SETTINGS.roleMenu = currentRoleMenu();
  const roles = Object.keys(roleMenu);
  const isDeveloper = App.session.role === 'Developer';
  const canEditRole = role => isDeveloper ? role !== 'Developer' : !['Developer','Super Administrator'].includes(role);
  const modules = ALL_NAV_KEYS.filter(k=>k!=='logout');
  const hiddenRoleColumns = new Set((Array.isArray(App.settingsHiddenRoleColumns) ? App.settingsHiddenRoleColumns : []).filter(role=>roles.includes(role)));
  App.settingsHiddenRoleColumns = Array.from(hiddenRoleColumns);
  const secretarialModules = typeof SECRETARIAL_MODULES !== 'undefined' ? SECRETARIAL_MODULES : [];
  const secretarialPermissionRows = secretarialModules.map(module=>{
    const permission = typeof secretarialPermissionKey === 'function' ? secretarialPermissionKey(module.key) : `secretarial:${module.key}`;
    return `<tr><td class="left">${module.title}</td><td class="left">${module.group}</td>${roles.map(r=>{
      const isAll = roleMenu[r]==='all';
      const checked = isAll || (Array.isArray(roleMenu[r]) && roleMenu[r].includes(permission));
      const locked = !canEditRole(r);
      return `<td><input type="checkbox" data-role="${r}" data-mod="${permission}" ${checked?'checked':''} ${locked?'disabled title="This role is managed by a higher authority"':''}></td>`;
    }).join('')}</tr>`;
  }).join('');
  body.innerHTML = `
    <div class="panel">
      <h2>Roles</h2>
      <div class="panel-sub">Developer has fixed full access and can edit every other role. Super Administrator can manage the other roles and retains Settings access.</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <input type="text" id="newRoleName" placeholder="New role name" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;">
        <select id="copyFromRole"><option value="">Start blank</option>${roles.map(r=>`<option value="${r}">Copy from ${r}</option>`).join('')}</select>
        <button class="btn sm" id="addRoleBtn">+ Add role</button>
      </div>
    </div>
    <div class="panel">
      <h2>Module visibility per role</h2>
      <div class="panel-sub">Tick which modules each role can see. This controls menu visibility (view access) &mdash; remember it is UI-level, not real security (see login note).</div>
      <div id="roleModuleFilterBar" class="role-module-filterbar"></div>
      <div class="table-wrap settings-role-table-wrap"><table id="roleVisibilityTable" class="settings-role-table">
        <thead><tr><th class="left">Module</th>${roles.map(r=>`<th>${r}</th>`).join('')}</tr></thead>
        <tbody>${modules.map(m=>`<tr><td class="left">${PAGE_TITLE[m]||m}</td>
          ${roles.map(r=>{
            const isAll = roleMenu[r]==='all';
            const checked = isAll || (Array.isArray(roleMenu[r]) && roleMenu[r].includes(m));
            const locked = !canEditRole(r) || (r==='Super Administrator' && m==='settings');
            const lockTitle = r==='Developer' ? 'Developer access is protected' : r==='Super Administrator' && m==='settings' ? 'Required for Super Administrator user management' : 'This role is managed by a higher authority';
            return `<td><input type="checkbox" data-role="${r}" data-mod="${m}" ${checked?'checked':''} ${locked?`disabled title="${lockTitle}"`:''}></td>`;
          }).join('')}</tr>`).join('')}
        </tbody>
      </table></div>
      <div class="modal-actions"><button class="btn sm" id="saveRolesBtn">Save permissions</button></div>
    </div>
    <div class="panel">
      <h2>Secretarial Office permissions</h2>
      <div class="panel-sub">Control access to each Secretarial Office module, including reports, records, workflow and audit functions.</div>
      <div class="table-wrap"><table>
        <thead><tr><th class="left">Module</th><th class="left">Area</th>${roles.map(r=>`<th>${r}</th>`).join('')}</tr></thead>
        <tbody>${secretarialPermissionRows}</tbody>
      </table></div>
    </div>
    <div class="panel">
      <h2>Remove a role</h2>
      <div style="display:flex;gap:8px;align-items:center;">
        <select id="delRoleSel">${roles.filter(r=>!['Developer','Super Administrator'].includes(r)).map(r=>`<option value="${r}">${r}</option>`).join('')}</select>
        <button class="btn line sm" id="delRoleBtn" style="color:var(--bad);">Delete role</button>
      </div>
    </div>
  `;
  const roleTable = body.querySelector('#roleVisibilityTable');
  const roleFilterBar = body.querySelector('#roleModuleFilterBar');
  const roleHeaderCells = roleTable.querySelectorAll('thead th');
  roles.forEach((role,index)=>{
    const columnIndex = index + 1;
    if(roleHeaderCells[columnIndex]) roleHeaderCells[columnIndex].dataset.roleColumn = role;
    roleTable.querySelectorAll('tbody tr').forEach(row=>{
      if(row.cells[columnIndex]) row.cells[columnIndex].dataset.roleColumn = role;
    });
  });
  const filterLabel = document.createElement('label');
  filterLabel.className = 'role-module-search';
  filterLabel.textContent = 'Filter modules';
  const moduleSearch = document.createElement('input');
  moduleSearch.type = 'search';
  moduleSearch.id = 'roleModuleSearch';
  moduleSearch.placeholder = 'Type a module name';
  moduleSearch.value = App.settingsRoleModuleFilter || '';
  filterLabel.appendChild(moduleSearch);
  const columnPicker = document.createElement('details');
  columnPicker.className = 'role-column-picker';
  const columnSummary = document.createElement('summary');
  const columnOptions = document.createElement('div');
  columnOptions.className = 'role-column-options';
  const columnActions = document.createElement('div');
  columnActions.className = 'role-column-actions';
  const showColumns = document.createElement('button');
  showColumns.type = 'button';
  showColumns.className = 'btn line sm';
  showColumns.textContent = 'Show all';
  const hideColumns = document.createElement('button');
  hideColumns.type = 'button';
  hideColumns.className = 'btn line sm';
  hideColumns.textContent = 'Hide all';
  const matchCount = document.createElement('span');
  matchCount.className = 'role-module-match-count';
  roles.forEach(role=>{
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'role-column-toggle';
    checkbox.value = role;
    checkbox.checked = !hiddenRoleColumns.has(role);
    label.appendChild(checkbox);
    label.appendChild(document.createTextNode(role));
    columnOptions.appendChild(label);
  });
  columnActions.append(showColumns, hideColumns);
  columnPicker.append(columnSummary, columnOptions, columnActions);
  roleFilterBar.append(filterLabel, columnPicker, matchCount);
  const applyRoleModuleFilters = ()=>{
    const query = moduleSearch.value.trim().toLowerCase();
    App.settingsRoleModuleFilter = moduleSearch.value;
    let visibleRows = 0;
    roleTable.querySelectorAll('tbody tr').forEach(row=>{
      row.hidden = !!query && !row.cells[0].textContent.toLowerCase().includes(query);
      if(!row.hidden) visibleRows++;
    });
    roleTable.querySelectorAll('[data-role-column]').forEach(cell=>{
      cell.hidden = hiddenRoleColumns.has(cell.dataset.roleColumn);
    });
    columnSummary.textContent = `Role columns (${roles.length-hiddenRoleColumns.size}/${roles.length} visible)`;
    matchCount.textContent = `${visibleRows} of ${modules.length} modules`;
  };
  moduleSearch.oninput = applyRoleModuleFilters;
  columnOptions.querySelectorAll('.role-column-toggle').forEach(checkbox=> checkbox.onchange = ()=>{
    if(checkbox.checked) hiddenRoleColumns.delete(checkbox.value); else hiddenRoleColumns.add(checkbox.value);
    App.settingsHiddenRoleColumns = Array.from(hiddenRoleColumns);
    applyRoleModuleFilters();
  });
  showColumns.onclick = ()=>{
    hiddenRoleColumns.clear();
    App.settingsHiddenRoleColumns = [];
    columnOptions.querySelectorAll('.role-column-toggle').forEach(checkbox=>checkbox.checked=true);
    applyRoleModuleFilters();
  };
  hideColumns.onclick = ()=>{
    roles.forEach(role=>hiddenRoleColumns.add(role));
    App.settingsHiddenRoleColumns = Array.from(hiddenRoleColumns);
    columnOptions.querySelectorAll('.role-column-toggle').forEach(checkbox=>checkbox.checked=false);
    applyRoleModuleFilters();
  };
  applyRoleModuleFilters();
  document.getElementById('addRoleBtn').onclick = async ()=>{
    const name = document.getElementById('newRoleName').value.trim(); if(!name) return;
    if(roleMenu[name]){ alert('That role already exists.'); return; }
    const copyFrom = document.getElementById('copyFromRole').value;
    roleMenu[name] = copyFrom && roleMenu[copyFrom] ? (roleMenu[copyFrom]==='all'? [...ALL_NAV_KEYS, ...SECRETARIAL_PERMISSION_KEYS] : [...roleMenu[copyFrom]]) : ['dashboard','logout'];
    await DB.set('settings', SETTINGS); await logAction(`Created role ${name}`);
    renderSettings();
  };
  document.getElementById('saveRolesBtn').onclick = async ()=>{
    roles.forEach(r=>{
      if(r==='Developer' || (!isDeveloper && r==='Super Administrator')) return;
      const checks = document.querySelectorAll(`input[data-role="${r}"]`);
      const allowed = Array.from(checks).filter(c=>c.checked).map(c=>c.dataset.mod);
      if(!allowed.includes('logout')) allowed.push('logout');
      if(r==='Super Administrator' && !allowed.includes('settings')) allowed.push('settings');
      roleMenu[r] = allowed;
    });
    roleMenu.Developer = 'all';
    await DB.set('settings', SETTINGS); await logAction('Updated role permissions');
    buildSidebar();
    alert('Permissions saved.');
  };
  document.getElementById('delRoleBtn').onclick = async ()=>{
    const r = document.getElementById('delRoleSel').value; if(!r) return;
    if(!confirm(`Delete role "${r}"? Anyone currently signed in as this role keeps their session but new sign-ins won't offer it.`)) return;
    delete roleMenu[r];
    await DB.set('settings', SETTINGS); await logAction(`Deleted role ${r}`);
    renderSettings();
  };
}

/* ---- User Accounts (approvals, role changes, activate/suspend, password resets) ---- */
function renderCloudFunctionStatusPanel(caps){
  caps = caps || { mode:'limited', cloudFunctions:false, reason:'Cloud Functions have not been checked yet.' };
  const cleanText = s => String(s || '').replace(/[&<>"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
  const active = !!caps.cloudFunctions;
  const badge = active ? '<span class="badge grade-A">Full mode</span>' : '<span class="badge grade-C">Limited mode</span>';
  const detail = active
    ? 'Cloud Functions are deployed and server-side actions can run automatically. Admin password reset is available in this browser.'
    : 'Optional Cloud Functions are disabled by default. Core app data continues to use Supabase; native email resets and the documented emergency reset path remain available.';
  const reason = !active && caps.reason ? `<div class="panel-sub" style="margin-top:6px;">${cleanText(caps.reason)}</div>` : '';
  return `
    <div class="panel">
      <h2>Cloud Functions status ${badge}</h2>
      <div class="panel-sub">${detail}</div>
      ${reason}
    </div>`;
}

async function renderSettingsAccounts(body){
  const users = await DB.get('users', {});
  const list = Object.values(users).sort((a,b)=> (b.createdAt||0)-(a.createdAt||0));
  const pending = list.filter(u=>u.status==='Pending Approval');
  const roles = ['Developer','Super Administrator','Administrator','Head Teacher','Accountant','Bursar','Finance Officer','Auditor','Procurement Officer','Store Manager','HR','Secretary','Senior Secretary','Head Secretary','Teacher','Data Entry Clerk','Parent','Student'];
  const isDeveloperSession = !!(App.session && App.session.role==='Developer');
  const pwRequests = await Auth.listPasswordResetRequests();
  const usersByUsername = {};
  list.forEach(u=> usersByUsername[(u.username||'').toLowerCase()] = u);
  const functionCaps = (window.FB && window.FB.getCapabilities) ? window.FB.getCapabilities() : null;
  if (window.FB && window.FB.detectCapabilities && functionCaps && !functionCaps.checkedAt) {
    window.FB.detectCapabilities().then(()=>{ if(settingsTab==='accounts') renderSettings(); });
  }

  body.innerHTML = `
    ${renderCloudFunctionStatusPanel(functionCaps)}
    <div class="panel-sub" style="margin:0 0 12px;">The approval queue shows privileged-role requests and accounts that need a manual identity check. Other roles, such as Teacher, activate immediately and appear as Active under All accounts.</div>

    ${pending.length ? `
    <div class="panel" style="border-left:3px solid var(--gold);">
      <h2>Pending approval (${pending.length})</h2>
      <div class="panel-sub">Review these accounts before approving their requested role. Accounts marked for manual username/NRC review could not check the registration indexes, so confirm the submitted identity details before approval.</div>
      <div class="table-wrap"><table>
        <thead><tr><th class="sn-th">SN</th><th class="left">Name</th><th class="left">Username</th><th>DOB</th><th>NRC</th><th>Requested role</th><th>Currently</th><th>Identity check</th><th></th></tr></thead>
        <tbody>${pending.map((u,i)=>`<tr>
          <td class="sn-cell">${i+1}</td><td class="left">${escAttr(u.name)}</td><td class="left">${escAttr(u.username)}</td>
          <td>${escAttr(u.dob)||'—'}</td><td>${escAttr(u.nrc)||'—'}</td>
          <td><span class="badge grade-Bplus">${escAttr(u.requestedRole)||escAttr(u.role)}</span></td>
          <td>${escAttr(u.role)}</td>
          <td>${u.verificationPending ? '<span class="badge grade-C">Manual check required</span>' : '<span class="badge grade-A">Indexes checked</span>'}</td>
          <td>${u.requestedRole==='Developer' && !isDeveloperSession ? '<span class="panel-sub">Developer review required</span>' : `<button class="btn sm" data-approve="${u.uid}">Approve</button> <button class="btn line sm" data-reject="${u.uid}">Decline</button>`}</td>
        </tr>`).join('')}</tbody>
      </table></div>
    </div>` : ''}

    ${pwRequests.length ? `
    <div class="panel" style="border-left:3px solid var(--gold);">
      <h2>Password reset requests (${pwRequests.length})</h2>
      <div class="panel-sub">These came through "Ask an Administrator" (the manual fallback for accounts with no email on file, or when email delivery fails) — most people with a real email on file can now reset their own password via the automatic email link instead. Check the date of birth and NRC below against what the person entered at registration before setting a new password.</div>
      <div class="table-wrap"><table>
        <thead><tr><th class="sn-th">SN</th><th class="left">Username</th><th class="left">DOB / NRC entered</th><th class="left">Identity check</th><th class="left">Note</th><th>Requested</th><th></th></tr></thead>
        <tbody>${pwRequests.map((r,i)=>{
          const matched = usersByUsername[(r.username||'').toLowerCase()];
          const dobOk = matched && matched.dob && r.dob && matched.dob === r.dob;
          const nrcOk = matched && matched.nrc && r.nrc && (matched.nrc||'').trim().toLowerCase() === (r.nrc||'').trim().toLowerCase();
          let checkHtml;
          if(!matched){ checkHtml = `<span class="badge grade-dash">No account found</span>`; }
          else if(dobOk && nrcOk){ checkHtml = `<span class="badge grade-A">Matches on file</span>`; }
          else { checkHtml = `<span class="badge grade-C">Does not match — verify another way</span>`; }
          return `<tr>
          <td class="sn-cell">${i+1}</td><td class="left">${escAttr(r.username)}</td>
          <td class="left">${escAttr(r.dob)||'—'} &nbsp;/&nbsp; ${escAttr(r.nrc)||'—'}${matched? `<div style="font-size:11px;color:var(--ink-soft);margin-top:2px;">On file: ${escAttr(matched.dob)||'—'} / ${escAttr(matched.nrc)||'—'}</div>`:''}</td>
          <td class="left">${checkHtml}</td>
          <td class="left">${escAttr(r.note)||'—'}</td>
          <td class="num">${r.requestedAt? new Date(r.requestedAt).toLocaleString():'—'}</td>
          <td>${matched? `<button class="btn sm" data-setpw="${matched.uid}" data-setpw-req="${r.id}">Set password</button>` : ''} <button class="btn line sm" data-dismiss-req="${r.id}">Dismiss</button></td>
        </tr>`;}).join('')}</tbody>
      </table></div>
    </div>` : ''}

    <div class="panel">
      <h2>All accounts (${list.length})</h2>
      <div class="table-wrap"><table>
        <thead><tr><th class="sn-th">SN</th><th class="left">Name</th><th class="left">Username</th><th>Role</th><th>Status</th><th>Created</th><th></th></tr></thead>
        <tbody>${list.length? list.map((u,i)=>{
          const protectedDeveloper = u.role==='Developer' && !isDeveloperSession;
          const lockedRole = protectedDeveloper || u.uid===App.session.uid;
          const roleOptions = roles.filter(r=>r!=='Developer' || isDeveloperSession || protectedDeveloper);
          return `<tr>
          <td class="sn-cell">${i+1}</td><td class="left">${u.name}</td><td class="left">${u.username}</td>
          <td><select data-rolesel="${u.uid}" ${lockedRole?`disabled title="${protectedDeveloper?'Developer accounts are independent and protected':'You cannot change your own role'}"`:''} style="padding:5px 7px;border-radius:6px;border:1px solid var(--line);">${roleOptions.map(r=>`<option ${u.role===r?'selected':''}>${r}</option>`).join('')}</select></td>
          <td><span class="badge grade-${u.status==='Active'?'A':'dash'}">${u.status==='Pending Approval'? 'Pending':u.status}</span></td>
          <td class="num">${u.createdAt? new Date(u.createdAt).toLocaleDateString():'—'}</td>
          <td>
            ${protectedDeveloper ? '<span class="panel-sub">Protected account</span>' : `<button class="btn line sm" data-setpw="${u.uid}">Set password</button>
            ${u.status==='Suspended' ? `<button class="btn sm" data-activate="${u.uid}">Reactivate</button>` : `<button class="btn line sm" data-suspend="${u.uid}">Suspend</button>`}`}
          </td>
        </tr>`;}).join('') : `<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--ink-soft);">No accounts registered yet.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;

  body.querySelectorAll('[data-approve]').forEach(btn=> btn.onclick = async ()=>{ await Auth.approve(btn.dataset.approve); renderSettings(); });
  body.querySelectorAll('[data-reject]').forEach(btn=> btn.onclick = async ()=>{ if(confirm('Decline this role request? The account stays active at its current role.')){ await Auth.reject(btn.dataset.reject); renderSettings(); } });
  body.querySelectorAll('[data-suspend]').forEach(btn=> btn.onclick = async ()=>{ if(confirm('Suspend this account? They will keep their Supabase login but should be told not to use it — this app has no way to force sign them out remotely.')){ await Auth.setStatus(btn.dataset.suspend, 'Suspended'); renderSettings(); } });
  body.querySelectorAll('[data-activate]').forEach(btn=> btn.onclick = async ()=>{ await Auth.setStatus(btn.dataset.activate, 'Active'); renderSettings(); });
  body.querySelectorAll('[data-rolesel]').forEach(sel=> sel.onchange = async ()=>{ await Auth.changeRole(sel.dataset.rolesel, sel.value); renderSettings(); });
  body.querySelectorAll('[data-dismiss-req]').forEach(btn=> btn.onclick = async ()=>{ await Auth.dismissPasswordResetRequest(btn.dataset.dismissReq); renderSettings(); });
  body.querySelectorAll('[data-setpw]').forEach(btn=> btn.onclick = ()=> openSetPasswordModal(btn.dataset.setpw, btn.dataset.setpwReq));
}

function openSetPasswordModal(uid, requestId){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Set new password</h3><div class="sub">Choose a new password for this account, then tell them what it is — they aren't notified automatically.</div></div><button class="modal-close" id="setpwClose">&times;</button></div>
    <div class="modal-body">
      <div class="field"><label>New password</label><input type="password" id="setpwNew" placeholder="min. 6 characters"></div>
      <div class="field"><label>Confirm password</label><input type="password" id="setpwConfirm"></div>
      <div id="setpwError" style="display:none;background:#7A2020;color:#fff;font-size:12px;padding:8px 10px;border-radius:8px;margin:10px 0;"></div>
      <div class="modal-actions"><button class="btn line sm" id="setpwCancelBtn">Cancel</button><button class="btn sm" id="setpwSaveBtn">Set password</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('setpwClose').onclick = closeModal;
  document.getElementById('setpwCancelBtn').onclick = closeModal;
  document.getElementById('setpwSaveBtn').onclick = async ()=>{
    const pw = document.getElementById('setpwNew').value;
    const pw2 = document.getElementById('setpwConfirm').value;
    const errEl = document.getElementById('setpwError');
    errEl.style.display = 'none';
    if(pw !== pw2){ errEl.textContent = 'Passwords do not match.'; errEl.style.display = 'block'; return; }
    const btn = document.getElementById('setpwSaveBtn');
    btn.disabled = true; btn.textContent = 'Setting…';
    const result = await Auth.adminSetPassword(uid, pw, requestId);
    btn.disabled = false; btn.textContent = 'Set password';
    if(!result.ok){ errEl.textContent = result.error; errEl.style.display = 'block'; return; }
    closeModal();
    alert('Password updated.');
    renderSettings();
  };
}

async function renderSettingsStorage(body){
  const config = typeof secDocumentStorageConfig === 'function' ? secDocumentStorageConfig() : {source:'googleDrive', rootPath:'school-supporting-documents', folderUrl:'', folderName:'School supporting documents'};
  const files = [];
  if(typeof SECRETARIAL_WORKSPACES !== 'undefined'){
    for(const [key, workspace] of Object.entries(SECRETARIAL_WORKSPACES)){
      const records = await DB.get(workspace.storageKey, []);
      records.forEach(record=>{
        (Array.isArray(record.supportingDocuments) ? record.supportingDocuments : []).forEach(doc=>files.push({key, workspace, record, doc}));
      });
    }
  }
  const firebaseOption = typeof secFirebaseStorageEnabled === 'function' && secFirebaseStorageEnabled()
    ? '<option value="firebase" '+(config.source==='firebase'?'selected':'')+'>Current system folder (Supabase Storage)</option>'
    : '<option value="firebase" disabled>Current system folder (Supabase Storage - future)</option>';
  const sourceOptions = firebaseOption + [
    ['googleDrive','Google Drive'],
    ['oneDrive','OneDrive'],
    ['otherCloud','Other cloud folder']
  ].map(option=>'<option value="'+option[0]+'" '+(config.source===option[0]?'selected':'')+'>'+option[1]+'</option>').join('');
  const fileRows = files.map(item=>{
    const related = item.record.title || item.record.subject || item.record.applicant || item.record.name || item.record.task || item.record.item || 'Record';
    const source = typeof secStorageSourceLabel==='function' ? secStorageSourceLabel(item.doc.source) : (item.doc.source || 'Configured folder');
    return '<tr><td class="left">'+secEsc(item.doc.name||'Supporting document')+'</td><td class="left">'+secEsc(item.workspace.singular)+' · '+secEsc(related)+'</td><td class="left">'+secEsc(source)+'</td><td>'+(item.doc.uploadedAt?fmtDateTime(item.doc.uploadedAt):'—')+'</td><td><button class="edit-col-btn" data-storage-open="'+escAttr(item.doc.url||'')+'">Open</button> <button class="del-col-btn" data-storage-delete="'+escAttr(item.key+'|'+item.record.id+'|'+item.doc.id)+'">Delete</button></td></tr>';
  }).join('');
  body.innerHTML = '<div class="panel"><h2>Supporting document storage</h2><div class="panel-sub">Choose where supporting documents are tracked. Direct Supabase uploads are reserved for a future subscription tier; external folders remain available through designated links.</div><div class="field-grid"><div class="field"><label>Folder source</label><select id="docStorageSource">'+sourceOptions+'</select></div><div class="field"><label>Folder name</label><input id="docStorageFolderName" value="'+escAttr(config.folderName||'School supporting documents')+'"></div><div class="field"><label>Folder root</label><input id="docStorageRoot" value="'+escAttr(config.rootPath||'school-supporting-documents')+'" placeholder="school-supporting-documents"></div><div class="field"><label>Designated folder link or path</label><input id="docStorageUrl" type="url" value="'+escAttr(config.folderUrl||'')+'" placeholder="https://drive.google.com/... or https://..."></div></div><div class="storage-settings-note" id="docStorageHint"></div><div class="modal-actions"><button class="btn line sm" id="openDocStorageFolder">Open related folder</button><button class="btn sm" id="saveDocStorage">Save storage settings</button></div></div><div class="panel"><h2>Supporting documents</h2><div class="panel-sub">'+files.length+' linked document'+(files.length===1?'':'s')+' across Secretarial Office records.</div><div class="table-wrap"><table><thead><tr><th class="left">File</th><th class="left">Related record</th><th class="left">Source</th><th>Added</th><th></th></tr></thead><tbody>'+fileRows+(fileRows?'':'<tr><td colspan="5" class="empty-note">No supporting documents have been added.</td></tr>')+'</tbody></table></div></div>';
  const hint = document.getElementById('docStorageHint');
  const paintHint = ()=>{
    const source = document.getElementById('docStorageSource').value;
    hint.textContent = source==='firebase'
      ? 'Supabase Storage is reserved for a future subscription tier. Choose an external folder to keep using document links.'
      : 'Provide the designated external folder link. The system records the link and keeps the file connected to its related record; cloud-provider sign-in and deletion remain with that provider.';
  };
  paintHint();
  optionalChangeTarget('docStorageSource').onchange = paintHint;
  document.getElementById('docStorageRoot').oninput = paintHint;
  document.getElementById('saveDocStorage').onclick = async()=>{
    const source = document.getElementById('docStorageSource').value;
    const rootPath = document.getElementById('docStorageRoot').value.trim();
    const folderUrl = document.getElementById('docStorageUrl').value.trim();
    if(!rootPath){ alert('Enter a folder root.'); return; }
    if(source==='firebase' && !(typeof secFirebaseStorageEnabled === 'function' && secFirebaseStorageEnabled())){ alert('Supabase Storage is reserved for a future subscription tier. Choose an external folder instead.'); return; }
    if(source!=='firebase' && !folderUrl){ alert('Enter the designated external folder link.'); return; }
    SETTINGS.documentStorage = {source, rootPath:typeof secSafeStoragePath==='function'?secSafeStoragePath(rootPath):rootPath, folderUrl, folderName:document.getElementById('docStorageFolderName').value.trim() || 'School supporting documents'};
    await DB.set('settings', SETTINGS);
    await logAction('Updated document storage settings');
    renderSettingsStorage(body);
  };
  document.getElementById('openDocStorageFolder').onclick = ()=>{
    const current = typeof secDocumentStorageConfig==='function' ? secDocumentStorageConfig() : config;
    if(current.source==='firebase' && !(typeof secFirebaseStorageEnabled === 'function' && secFirebaseStorageEnabled())){ alert('Supabase Storage is reserved for a future subscription tier.'); return; }
    const url = current.folderUrl || (current.source==='firebase' ? 'https://supabase.com/dashboard/project/kfmvsjugtuyhbidhbijm/storage/buckets' : '');
    if(!url){ alert('Save a designated folder link first.'); return; }
    window.open(url, '_blank', 'noopener');
  };
  document.querySelectorAll('[data-storage-open]').forEach(button=>button.onclick=()=>{
    const url = button.dataset.storageOpen;
    if(url) window.open(url, '_blank', 'noopener');
    else document.getElementById('openDocStorageFolder').click();
  });
  document.querySelectorAll('[data-storage-delete]').forEach(button=>button.onclick=async()=>{
    const [key, recordId, docId] = button.dataset.storageDelete.split('|');
    const workspace = SECRETARIAL_WORKSPACES[key];
    if(!workspace || !confirm('Delete this supporting document link and stored file?')) return;
    const records = await DB.get(workspace.storageKey, []);
    const record = records.find(item=>item.id===recordId);
    const doc = record && (record.supportingDocuments||[]).find(item=>item.id===docId);
    if(!record || !doc) return;
    // Future implementation placeholder: Supabase Storage file cleanup will be
    // added when the Storage service is enabled for this deployment.
    record.supportingDocuments = (record.supportingDocuments||[]).filter(item=>item.id!==docId);
    await DB.set(workspace.storageKey, records);
    await logAction('Deleted supporting document from '+workspace.singular.toLowerCase());
    renderSettingsStorage(body);
  });
}

/* ---- Backup & Restore ---- */
function renderSettingsBackup(body){
  body.innerHTML = `
    <div class="panel">
      <h2>Manual backup</h2>
      <div class="panel-sub">Downloads a single JSON file containing every term, class, pupil, score, attendance record, teacher, role, setting and log.</div>
      <button class="btn sm" id="fullBackupBtn">Download full backup</button>
    </div>
    <div class="panel">
      <h2>Migration export</h2>
      <div class="panel-sub">Download the school data and all application data entries for the Supabase migration. Keep this file private.</div>
      <button class="btn sm" id="migrationBackupBtn">Download migration backup</button>
    </div>
    <div class="panel">
      <h2>Automatic backup reminder</h2>
      <div class="panel-sub">This prototype cannot run a background schedule on its own (there's no server to keep it running when the tab is closed). As a practical substitute, turn on a reminder to download a manual backup periodically.</div>
      <label style="font-size:13px;display:flex;align-items:center;gap:8px;">
        <input type="checkbox" id="autoBackupReminder" ${SETTINGS.autoBackupReminder?'checked':''}> Remind me to back up when I open Settings
      </label>
    </div>
    <div class="panel">
      <h2>Restore</h2>
      <div class="panel-sub">Choose a backup file previously downloaded from this system. This will overwrite current data.</div>
      <input type="file" accept="application/json" id="restoreInput">
    </div>
    <div class="panel">
      <h2>Backup history</h2>
      <div class="panel-sub">Local record of backups downloaded from this browser.</div>
      <div id="backupHistoryList">${(SETTINGS.backupHistory||[]).slice(0,10).map(b=>`<div class="log-row"><div class="t">${new Date(b).toLocaleString()}</div><div>Full backup downloaded</div></div>`).join('') || '<div class="empty-note">No backups recorded yet.</div>'}</div>
    </div>
  `;
  optionalChangeTarget('autoBackupReminder').onchange = async (e)=>{ SETTINGS.autoBackupReminder = e.target.checked; await DB.set('settings', SETTINGS); };
  document.getElementById('migrationBackupBtn').onclick = async ()=>{
    const button = document.getElementById('migrationBackupBtn');
    button.disabled = true;
    try{
      const data = await buildMigrationBackup();
      const blob = new Blob([JSON.stringify(data,null,2)], {type:'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'handmaid_sisters_migration_' + new Date().toISOString().slice(0,10) + '.json';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(url), 1000);
    }catch(err){
      alert('Could not export school data: ' + err.message);
    }finally{
      button.disabled = false;
    }
  };
  document.getElementById('fullBackupBtn').onclick = async ()=>{
    const meta = await DB.get('db:meta', {terms:App.terms, currentTermId:App.currentTermId});
    const out = { meta, settings: SETTINGS, classSubjects: CLASS_SUBJECTS, teachers: await DB.get('teachers',[]), users: await DB.get('users',[]),
      logs: await DB.get('logs',[]), students:{}, attendance:{} };
    for(const t of App.terms){
      out.students[t.id] = {};
      out.attendance[t.id] = {};
      for(const ck of ALL_CLASS_ORDER){
        out.students[t.id][ck] = await loadClassData(t.id, ck);
        out.attendance[t.id][ck] = await DB.get(`attendance:${t.id}:${ck}`, {});
      }
    }
    const blob = new Blob([JSON.stringify(out,null,2)], {type:'application/json'});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `handmaid_sisters_backup_${new Date().toISOString().slice(0,10)}.json`; a.click();
    SETTINGS.backupHistory = SETTINGS.backupHistory || []; SETTINGS.backupHistory.unshift(Date.now());
    await DB.set('settings', SETTINGS);
    await logAction('Downloaded full system backup');
    renderSettings();
  };
  optionalChangeTarget('restoreInput').onchange = async (e)=>{
    const file = e.target.files[0]; if(!file) return;
    if(!confirm('This will overwrite current data with the backup file. Continue?')) return;
    const text = await file.text();
    try{
      const data = JSON.parse(text);
      if(data.meta) await DB.set('db:meta', data.meta);
      if(data.settings){ SETTINGS = data.settings; await DB.set('settings', SETTINGS); }
      if(data.classSubjects){ CLASS_SUBJECTS = data.classSubjects; await DB.set('classSubjects', CLASS_SUBJECTS); }
      if(data.teachers) await DB.set('teachers', data.teachers);
      if(data.users) await DB.set('users', data.users);
      if(data.logs) await DB.set('logs', data.logs);
      if(data.students){ for(const termId in data.students){ for(const ck in data.students[termId]){ await DB.set(`students:${termId}:${ck}`, data.students[termId][ck]); } } }
      if(data.attendance){ for(const termId in data.attendance){ for(const ck in data.attendance[termId]){ await DB.set(`attendance:${termId}:${ck}`, data.attendance[termId][ck]); } } }
      await logAction('Restored system from backup file');
      if(!(await FB.push())) throw new Error('the data could not be saved to Supabase');
      alert('Restore complete. Reloading dashboard.');
      location.reload();
    }catch(err){ alert('Could not read that backup file: ' + err.message); }
  };
}

/* ---- System Logs ---- */
async function renderSettingsLogs(body){
  const logs = await DB.get('logs', []);
  body.innerHTML = `
    <div class="panel">
      <h2>System logs</h2>
      <div class="panel-sub">${logs.length} recent actions &mdash; logins, logouts, record changes, imports/exports, and settings changes.</div>
      <div style="display:flex;gap:8px;margin-bottom:12px;">
        <input type="text" id="logSearch" placeholder="Search logs…" style="padding:7px 10px;border:1px solid var(--line);border-radius:8px;flex:1;max-width:280px;">
        <button class="btn line sm" id="clearLogsBtn">Clear logs</button>
      </div>
      <div id="logListArea"></div>
    </div>`;
  function paint(q){
    const filtered = q ? logs.filter(l=> l.msg.toLowerCase().includes(q.toLowerCase()) || l.user.toLowerCase().includes(q.toLowerCase())) : logs;
    document.getElementById('logListArea').innerHTML = filtered.map(l=>`<div class="log-row"><div class="t">${new Date(l.ts).toLocaleString()}</div><div>${l.msg} <span style="color:var(--ink-soft);">&mdash; ${l.user} (${l.role})</span></div></div>`).join('') || `<div class="empty-note">No matching log entries.</div>`;
  }
  paint('');
  document.getElementById('logSearch').oninput = e=> paint(e.target.value);
  document.getElementById('clearLogsBtn').onclick = async ()=>{ if(!confirm('Clear all logs?')) return; await DB.set('logs', []); renderSettings(); };
}

/* ---- Appearance ---- */
function renderSettingsAppearance(body){
  if(!App.session || !['Developer','Super Administrator','Administrator'].includes(App.session.role)){
    body.innerHTML = `<div class="empty-note">Theme and card appearance settings require an Administrator role.</div>`;
    return;
  }
  const defaults = {
    attendance:{lightBackground:'#FFFFFF', darkBackground:'#202A3C', accent:'#2F5FB3', border:'#DCE5F2'},
    dashboard:{lightBackground:'#FFFDF8', darkBackground:'#2B211D', accent:'#6E1F2B', border:'#E7DCC8'},
    intelligence:{lightBackground:'#FFFFFF', darkBackground:'#2B211D', accent:'#3D6C86', border:'#D9E4E9'}
  };
  SETTINGS.theme = SETTINGS.theme || {};
  SETTINGS.theme.tableAppearance = Object.assign({}, DEFAULT_TABLE_APPEARANCE, SETTINGS.theme.tableAppearance || {});
  const tableAppearance = SETTINGS.theme.tableAppearance;
  SETTINGS.theme.cardThemes = SETTINGS.theme.cardThemes || {};
  const themes = {};
  Object.keys(defaults).forEach(k=>themes[k]=Object.assign({},defaults[k],SETTINGS.theme.cardThemes[k]||{}));
  const moduleLabels = {attendance:'Attendance cards',dashboard:'Dashboard cards',intelligence:'School Intelligence cards'};
  body.innerHTML = `
    <div class="panel">
      <h2>Theme &amp; appearance</h2>
      <div class="field-grid">
        <div class="field"><label>Primary color</label><input type="color" id="apPrimary" value="${SETTINGS.theme.primary}"></div>
        <div class="field"><label>Secondary color</label><input type="color" id="apSecondary" value="${SETTINGS.theme.secondary}"></div>
        <div class="field"><label>Font</label><select id="apFont">
          <option ${SETTINGS.theme.font==='Inter'?'selected':''}>Inter</option>
          <option ${SETTINGS.theme.font==='Fraunces'?'selected':''}>Fraunces</option>
          <option ${SETTINGS.theme.font==='Georgia'?'selected':''}>Georgia</option>
        </select></div>
        <div class="field"><label>Mode</label><select id="apMode">
          <option value="light" ${SETTINGS.theme.mode==='light'?'selected':''}>Light mode</option>
          <option value="dark" ${SETTINGS.theme.mode==='dark'?'selected':''}>Dark mode</option>
        </select></div>
      </div>
      <div class="panel-sub">Card colours are saved by functional area. Light and dark backgrounds are applied with the current mode; text colour adjusts automatically for contrast.</div>
      <div class="table-wrap"><table class="settings-card-theme-table">
        <thead><tr><th class="left">Area</th><th>Light background</th><th>Dark background</th><th>Accent</th><th>Border</th></tr></thead>
        <tbody>${Object.keys(defaults).map(k=>`<tr><td class="left">${moduleLabels[k]}</td>
          <td><input type="color" data-card-theme="${k}" data-card-prop="lightBackground" value="${themes[k].lightBackground}"></td>
          <td><input type="color" data-card-theme="${k}" data-card-prop="darkBackground" value="${themes[k].darkBackground}"></td>
          <td><input type="color" data-card-theme="${k}" data-card-prop="accent" value="${themes[k].accent}"></td>
          <td><input type="color" data-card-theme="${k}" data-card-prop="border" value="${themes[k].border}"></td></tr>`).join('')}</tbody>
      </table></div>
      <div class="empty-note">Attendance palette affects Pupils Attendance cards, Attendance analytics cards, and their registered quick actions. Other module cards retain their own layout and colour tokens.</div>
      <h2>Table &amp; report layout</h2>
      <div class="panel-sub">Adjust shared table borders, text size, text weight and row spacing. Report cards use compact page margins to reduce unused space when printed.</div>
      <div class="field-grid appearance-table-controls">
        <div class="field"><label for="apTableBorderColor">Table outline color</label><input type="color" id="apTableBorderColor" value="${tableAppearance.borderColor}"></div>
        <div class="field"><label for="apReportOrientation">Report card orientation</label><select id="apReportOrientation"><option value="portrait" ${tableAppearance.reportCardOrientation==='portrait'?'selected':''}>Portrait</option><option value="landscape" ${tableAppearance.reportCardOrientation==='landscape'?'selected':''}>Landscape</option></select></div>
        <div class="field"><label for="apTableBorderWidth">Table border / outline weight</label><div class="appearance-range-control"><input type="range" id="apTableBorderWidth" min="0" max="4" step="1" value="${tableAppearance.borderWidth}"><output id="apTableBorderWidthValue">${tableAppearance.borderWidth} px</output></div></div>
        <div class="field"><label for="apTableFontSize">Table text size</label><div class="appearance-range-control"><input type="range" id="apTableFontSize" min="9" max="18" step="1" value="${tableAppearance.fontSize}"><output id="apTableFontSizeValue">${tableAppearance.fontSize} px</output></div></div>
        <div class="field"><label for="apTableFontWeight">Table text weight</label><div class="appearance-range-control"><input type="range" id="apTableFontWeight" min="300" max="700" step="100" value="${tableAppearance.fontWeight}"><output id="apTableFontWeightValue">${tableAppearance.fontWeight}</output></div></div>
        <div class="field"><label for="apTableRowSpacing">Space between table rows</label><div class="appearance-range-control"><input type="range" id="apTableRowSpacing" min="2" max="18" step="1" value="${tableAppearance.rowSpacing}"><output id="apTableRowSpacingValue">${tableAppearance.rowSpacing} px</output></div></div>
      </div>
      <div class="modal-actions"><button class="btn sm" id="saveApBtn">Save &amp; apply</button></div>
      <div class="modal-actions"><button class="btn line sm" id="resetCardThemesBtn">Reset card colours</button></div>
      <div class="modal-actions"><button class="btn line sm" id="resetTableAppearanceBtn">Reset table &amp; report layout</button></div>
    </div>`;
  const readTableAppearanceControls = ()=>({
    borderColor:document.getElementById('apTableBorderColor').value,
    borderWidth:+document.getElementById('apTableBorderWidth').value,
    fontSize:+document.getElementById('apTableFontSize').value,
    fontWeight:+document.getElementById('apTableFontWeight').value,
    rowSpacing:+document.getElementById('apTableRowSpacing').value,
    reportCardOrientation:document.getElementById('apReportOrientation').value
  });
  const updateTableAppearancePreview = ()=>applyTableAppearance(readTableAppearanceControls());
  const rangeControls = [
    {id:'apTableBorderWidth',output:'apTableBorderWidthValue',suffix:' px'},
    {id:'apTableFontSize',output:'apTableFontSizeValue',suffix:' px'},
    {id:'apTableFontWeight',output:'apTableFontWeightValue',suffix:''},
    {id:'apTableRowSpacing',output:'apTableRowSpacingValue',suffix:' px'}
  ];
  const updateRangeOutput = ()=>rangeControls.forEach(item=>{
    document.getElementById(item.output).textContent = document.getElementById(item.id).value + item.suffix;
  });
  rangeControls.forEach(item=>document.getElementById(item.id).oninput=()=>{
    updateRangeOutput();
    updateTableAppearancePreview();
  });
  document.getElementById('apTableBorderColor').oninput=updateTableAppearancePreview;
  optionalChangeTarget('apReportOrientation').onchange=updateTableAppearancePreview;
  document.getElementById('resetTableAppearanceBtn').onclick=()=>{
    const defaults=DEFAULT_TABLE_APPEARANCE;
    document.getElementById('apTableBorderColor').value=defaults.borderColor;
    document.getElementById('apTableBorderWidth').value=defaults.borderWidth;
    document.getElementById('apTableFontSize').value=defaults.fontSize;
    document.getElementById('apTableFontWeight').value=defaults.fontWeight;
    document.getElementById('apTableRowSpacing').value=defaults.rowSpacing;
    document.getElementById('apReportOrientation').value=defaults.reportCardOrientation;
    updateRangeOutput();
    updateTableAppearancePreview();
  };
  document.getElementById('saveApBtn').onclick = async ()=>{
    if(!App.session || !['Developer','Super Administrator','Administrator'].includes(App.session.role)){
      alert('You do not have permission to change appearance settings.'); return;
    }
    SETTINGS.theme.primary = document.getElementById('apPrimary').value;
    SETTINGS.theme.secondary = document.getElementById('apSecondary').value;
    SETTINGS.theme.font = document.getElementById('apFont').value;
    SETTINGS.theme.mode = document.getElementById('apMode').value;
    SETTINGS.theme.tableAppearance = readTableAppearanceControls();
    SETTINGS.theme.cardThemes = {};
    document.querySelectorAll('[data-card-theme][data-card-prop]').forEach(input=>{
      const area = input.dataset.cardTheme, prop = input.dataset.cardProp;
      SETTINGS.theme.cardThemes[area] = SETTINGS.theme.cardThemes[area] || {};
      SETTINGS.theme.cardThemes[area][prop] = /^#[0-9a-f]{6}$/i.test(input.value) ? input.value : defaults[area][prop];
    });
    await DB.set('settings', SETTINGS); applyTheme(); await logAction('Updated appearance settings');
    alert('Applied.');
  };
  document.getElementById('resetCardThemesBtn').onclick = ()=>{
    document.querySelectorAll('[data-card-theme][data-card-prop]').forEach(input=>{ input.value = defaults[input.dataset.cardTheme][input.dataset.cardProp]; });
  };
}

/* ---- Parent attendance notifications ---- */
async function renderSettingsParentNotifications(body){
  if(!App.session || !['Developer','Super Administrator','Administrator'].includes(App.session.role)){
    body.innerHTML = `<div class="empty-note">Parent notification settings require an Administrator role.</div>`;
    return;
  }
  const cfg = parentNotificationConfig();
  const storedHistory = await DB.get('parentNotificationHistory', []);
  const history = Array.isArray(storedHistory) ? storedHistory : [];
  body.innerHTML = `
    <div class="panel">
      <h2>Parent attendance notifications</h2>
      <div class="panel-sub">Control which attendance events should be prepared for parent communication.</div>
      <div class="empty-note">No SMS or email provider is connected. Saving attendance continues normally. Automatic delivery remains unavailable; this page records internal-only decisions and provider-blocked attempts without sending messages.</div>
      <div class="field-grid">
        <div class="field"><label><input type="checkbox" id="pnEnabled" ${cfg.enabled?'checked':''}> Enable notification tracking</label></div>
        <div class="field"><label>Mode</label><select id="pnMode">
          <option value="internal-only" selected>Internal-only</option>
          <option value="automatic" disabled>Automatic (requires tested provider integration)</option>
        </select></div>
      </div>
      <div class="panel-sub">Record attendance events for:</div>
      <div class="field-grid">
        <div class="field"><label><input type="checkbox" data-pn-status="absent" ${cfg.triggers.absent?'checked':''}> Absent</label></div>
        <div class="field"><label><input type="checkbox" data-pn-status="late" ${cfg.triggers.late?'checked':''}> Late</label></div>
        <div class="field"><label><input type="checkbox" data-pn-status="present" ${cfg.triggers.present?'checked':''}> Present</label></div>
        <div class="field"><label>Message template</label><textarea id="pnTemplate" rows="3" maxlength="500">${escAttr(cfg.template)}</textarea></div>
        <div class="field"><label>Provider name (placeholder)</label><input id="pnProvider" value="${escAttr(cfg.provider.name||'')}" placeholder="e.g. approved SMS gateway"></div>
        <div class="field"><label>Sender ID (placeholder)</label><input id="pnSender" value="${escAttr(cfg.provider.senderId||'')}" placeholder="Configured by an administrator"></div>
      </div>
      <div class="panel-sub">Supported template fields: {pupilName}, {status}, {date}, {schoolName}. Provider credentials must be held server-side; this client does not store API keys.</div>
      <div class="modal-actions"><button class="btn sm" id="saveParentNotifications">Save settings</button></div>
    </div>
    <div class="panel">
      <h2>Notification history</h2>
      <div class="panel-sub">Latest ${Math.min(history.length,200)} attendance events. Entries show whether an event was internal-only, blocked by the missing provider, or had invalid contact details.</div>
      <div class="table-wrap"><table><thead><tr><th>SN</th><th class="left">Pupil</th><th>Date</th><th>Attendance</th><th>Parent contact</th><th class="left">Result</th><th>Recorded by</th><th>Recorded</th></tr></thead>
        <tbody>${history.length ? history.slice(0,200).map((item,i)=>`<tr><td>${i+1}</td><td class="left">${escAttr(item.pupilName||'—')}</td><td>${escAttr(item.date||'—')}</td><td>${escAttr(item.attendanceStatus||'—')}</td><td>${escAttr(item.contact||'—')}</td><td class="left">${escAttr(String(item.disposition||'—').replace(/_/g,' '))}</td><td>${escAttr(item.createdBy||'—')}</td><td>${item.createdAt?fmtDateTime(item.createdAt):'—'}</td></tr>`).join('') : `<tr><td colspan="8" style="text-align:center;padding:16px;">No notification events have been recorded.</td></tr>`}</tbody>
      </table></div>
    </div>`;
  document.getElementById('saveParentNotifications').onclick = async ()=>{
    if(!App.session || !['Developer','Super Administrator','Administrator'].includes(App.session.role)){
      alert('You do not have permission to change parent notification settings.'); return;
    }
    const mode = document.getElementById('pnMode').value;
    if(mode === 'automatic'){
      alert('Automatic delivery is unavailable until a provider is implemented, configured server-side, and tested.'); return;
    }
    const triggers = {};
    document.querySelectorAll('[data-pn-status]').forEach(el=>triggers[el.dataset.pnStatus]=el.checked);
    SETTINGS.parentNotifications = {
      enabled:document.getElementById('pnEnabled').checked,
      mode:'internal-only',
      triggers,
      template:document.getElementById('pnTemplate').value.trim(),
      provider:{name:document.getElementById('pnProvider').value.trim(),senderId:document.getElementById('pnSender').value.trim(),configured:false}
    };
    await DB.set('settings', SETTINGS);
    await logAction('Updated parent attendance notification settings');
    alert('Settings saved. No external messages are sent by this build.');
    renderSettings();
  };
}

/* ---- Developer (link) ---- */
function renderSettingsDeveloper(body){
  const isDev = App.session && App.session.role === 'Developer';
  body.innerHTML = `
    <div class="panel">
      <h2>Developer settings</h2>
      <div class="panel-sub">Deep system configuration &mdash; database, diagnostics, feature toggles, maintenance mode, footer branding.</div>
      ${isDev
        ? `<button class="btn sm" id="openDevBtn">Open Developer Backend</button>`
        : `<div class="empty-note">Restricted to the Developer role. Currently signed in as ${App.session? App.session.role : 'guest'}.</div>`}
    </div>`;
  if(isDev) document.getElementById('openDevBtn').onclick = ()=> goPage('devbackend');
}
