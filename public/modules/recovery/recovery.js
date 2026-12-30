/* Deleted pupils, delete reasons, backup & restore, and pupil/teacher files. Administrators only. */
const RECOVERY_ROLES = ['Developer', 'Super Administrator', 'Administrator'];
const isRecoveryAdmin = () => !!App.session && RECOVERY_ROLES.includes(App.session.role);
const DEFAULT_DELETE_REASONS = ['Transferred to another school', 'Duplicate record', 'Entered in error', 'Withdrawn by guardian', 'Completed school', 'Deceased'];
const deleteReasons = () => (SETTINGS.deleteReasons && SETTINGS.deleteReasons.length ? SETTINGS.deleteReasons : DEFAULT_DELETE_REASONS);
const denied = el => { el.innerHTML = '<div class="panel">Only administrators can open this.</div>'; };
const must = r => { if (r.error) throw new Error(r.error.message); return r.data; };

async function renderRecovery(){
  const main = document.getElementById('mainArea');
  if(!isRecoveryAdmin()) return denied(main);
  const rows = must(await supabase.from('deleted_students').select('id,deleted_at,deleted_by,reason,pupil').order('deleted_at', { ascending:false }));
  const users = await DB.get('users', {});
  main.innerHTML = `<div class="page-head"><div><h1>Deleted Pupils</h1><div class="meta">${rows.length} record(s) that can be restored</div></div></div>
    <div class="panel" style="overflow:auto;"><table style="width:100%;text-align:left;"><thead><tr><th>Pupil</th><th>ID</th><th>Class</th><th>Reason</th><th>Removed by</th><th>When</th><th></th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${escAttr(r.pupil.name || '')}</td><td>${escAttr(r.pupil.adm_no || '')}</td><td>${escAttr(r.pupil.class_key)}</td><td>${escAttr(r.reason || 'Not given')}</td>
      <td>${escAttr((users[r.deleted_by] || {}).name || 'System')}</td><td>${new Date(r.deleted_at).toLocaleString('en-GB')}</td><td><button class="btn sm" data-restore="${r.id}">Restore</button></td></tr>`).join('') || '<tr><td colspan="7">Nothing has been deleted.</td></tr>'}
    </tbody></table></div>`;
  main.querySelectorAll('[data-restore]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    try { await FB.push(); must(await supabase.rpc('restore_pupil', { archive_id: Number(b.dataset.restore) })); await logAction('Restored a deleted pupil'); await FB.push(); alert('Pupil restored.'); location.reload(); }
    catch(e){ alert('Could not restore: ' + e.message); b.disabled = false; }
  });
}

function renderDeleteReasons(body){
  if(!isRecoveryAdmin()) return denied(body);
  body.innerHTML = `<div class="panel"><h2>Delete reasons</h2><div class="panel-sub">One reason per line. These appear when a pupil is deleted.</div>
    <textarea id="reasonList" rows="10" style="width:100%;">${escAttr(deleteReasons().join('\n'))}</textarea><button class="btn sm" id="saveReasons">Save reasons</button></div>`;
  document.getElementById('saveReasons').onclick = async () => {
    const list = [...new Set(document.getElementById('reasonList').value.split('\n').map(s => s.trim()).filter(Boolean))];
    if(!list.length) return alert('Keep at least one reason.');
    SETTINGS.deleteReasons = list; await DB.set('settings', SETTINGS); alert('Saved.');
  };
}

/* ---------- Backup & restore ---------- */
const BACKUP_TABLES = { students:['term_id','class_key','row_key'], scores:['term_id','class_key','row_key','subject','assessment'], attendance:['term_id','class_key','day','row_key'],
  teachers:['row_key'], app_users:['uid'], activity_log:['row_key'], app_settings:['key'], docs:['collection','id'], deleted_students:['id'] };
const SETUP_KEYS = ['settings','db:meta','classSubjects','classTeachers','overallClassTeachers','sectionTeachers','subjectAllocations','examinations'];

async function readTable(table){
  const rows = [];
  for(let from = 0; ; from += 1000){
    let q = supabase.from(table).select('*');
    BACKUP_TABLES[table].forEach(k => { q = q.order(k); });
    if(table === 'docs') q = q.in('collection', ['username_index','nrc_index','password_reset_requests']);
    const data = must(await q.range(from, from + 999));
    rows.push(...data.map(r => { const { updated_at, ...rest } = r; return rest; }));
    if(data.length < 1000) return rows;
  }
}
async function listFiles(folder = ''){
  const items = must(await supabase.storage.from('school-files').list(folder, { limit: 1000 }));
  const out = [];
  for(const i of items){ const path = folder ? folder + '/' + i.name : i.name; if(i.id) out.push(path); else out.push(...await listFiles(path)); }
  return out;
}
async function makeBackup(kind){
  await FB.push();
  const tables = {};
  for(const t of kind === 'setup' ? ['app_settings','teachers','app_users'] : Object.keys(BACKUP_TABLES)) tables[t] = await readTable(t);
  if(kind === 'setup') tables.app_settings = tables.app_settings.filter(r => SETUP_KEYS.includes(r.key));
  const zip = new JSZip();
  zip.file('backup.xlsx', XLSX.write(BackupFormat.toWorkbook(XLSX, tables), { type:'array', bookType:'xlsx' }));
  if(kind === 'database') for(const path of await listFiles()) zip.file('files/' + path, must(await supabase.storage.from('school-files').download(path)));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await zip.generateAsync({ type:'blob' }));
  a.download = `school_${kind}_backup_${new Date().toISOString().slice(0,16).replace(/[:T]/g,'-')}.zip`;
  a.click();
}
async function restoreBackup(file, exact, say){
  const zip = /\.zip$/i.test(file.name) ? await JSZip.loadAsync(file) : null;
  const bytes = zip ? await zip.file('backup.xlsx').async('uint8array') : new Uint8Array(await file.arrayBuffer());
  const tables = BackupFormat.fromWorkbook(XLSX, XLSX.read(bytes, { type:'array', cellDates:true }));
  if(!Object.keys(tables).some(t => BACKUP_TABLES[t])) throw new Error('This is not a school backup file.');
  await FB.push();
  const send = async ops => { for(let i = 0; i < ops.length; i += 500){ must(await supabase.rpc('save_changes', { ops: ops.slice(i, i + 500) })); say(`Restoring… ${Math.min(i + 500, ops.length)} of ${ops.length}`); } };
  for(const t of ['app_users','teachers','app_settings','students','scores','attendance','activity_log']){
    if(tables[t]) await send(tables[t].map(row => ({ t, op:'put', row })));
  }
  if(exact) for(const t of ['attendance','scores','students','teachers']){
    if(!tables[t]) continue;
    const key = r => JSON.stringify(BACKUP_TABLES[t].map(k => String(r[k])));
    const keep = new Set(tables[t].map(key));
    await send((await readTable(t)).filter(r => !keep.has(key(r))).map(row => ({ t, op:'del', row })));
  }
  // Username and NRC lists belong to the logins, which are not restored; they rebuild at sign-in.
  const docs = (tables.docs || []).filter(d => d.collection === 'password_reset_requests');
  if(docs.length) must(await supabase.from('docs').upsert(docs));
  if(tables.deleted_students && tables.deleted_students.length) must(await supabase.rpc('restore_archive', { rows: tables.deleted_students }));
  if(zip) for(const name of Object.keys(zip.files).filter(n => n.startsWith('files/') && !zip.files[n].dir)){
    const path = name.slice(6), ext = path.split('.').pop().toLowerCase();
    const type = { png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp', pdf:'application/pdf' }[ext] || 'application/octet-stream';
    must(await supabase.storage.from('school-files').upload(path, await zip.file(name).async('blob'), { upsert:true, contentType:type }));
  }
}
function renderBackupCentre(body){
  if(!isRecoveryAdmin()) return denied(body);
  body.innerHTML = `<div class="panel"><h2>1. System setup backup</h2><div class="panel-sub">School details and logo, terms, classes, subjects, exams, assignments, teachers and accounts.</div><button class="btn sm" id="bkSetup">Download setup backup</button></div>
    <div class="panel"><h2>2. Full database backup</h2><div class="panel-sub">Every saved record and uploaded file. It contains personal data, so store it safely. Passwords and chat messages are not included.</div><button class="btn sm" id="bkData">Download database backup</button></div>
    <div class="panel"><h2>3. Restore</h2><div class="panel-sub">Choose a backup .zip, or an edited backup.xlsx. Rows in the file are added or updated. A copy of the current data downloads first.</div>
      <input type="file" id="bkFile" accept=".zip,.xlsx"><label style="display:block;margin:10px 0;"><input type="checkbox" id="bkExact"> Also remove pupils, teachers, scores and attendance that are not in the file</label>
      <button class="btn sm" id="bkRestore">Restore</button> <span id="bkStatus"></span></div>`;
  const status = document.getElementById('bkStatus');
  const run = kind => async () => { try { await makeBackup(kind); } catch(e){ alert('Backup failed: ' + e.message); } };
  document.getElementById('bkSetup').onclick = run('setup');
  document.getElementById('bkData').onclick = run('database');
  document.getElementById('bkRestore').onclick = async () => {
    const file = document.getElementById('bkFile').files[0];
    if(!file) return alert('Choose a backup file first.');
    const exact = document.getElementById('bkExact').checked;
    if(!confirm(exact ? 'Restore and REMOVE records that are not in this file?' : 'Restore this file into the live database?')) return;
    const btn = document.getElementById('bkRestore'); btn.disabled = true;
    try { status.textContent = 'Saving a safety copy…'; await makeBackup('database'); await restoreBackup(file, exact, m => { status.textContent = m; }); alert('Restore complete.'); location.reload(); }
    catch(e){ status.textContent = ''; btn.disabled = false; alert('Restore stopped: ' + e.message + '. Some rows may already be updated; the safety copy holds the earlier data.'); }
  };
}

/* ---------- Pupil and teacher files ---------- */
async function renderFileStore(body){
  if(!isRecoveryAdmin()) return denied(body);
  const people = [];
  for(const ck of await visibleClassKeysForSession()) for(const s of await loadClassData(App.currentTermId, ck)) people.push({ path:'pupils/' + s.id, label:`${s.name} (${s.admNo || ''})` });
  (await DB.get('teachers', [])).forEach((t, i) => people.push({ path:'teachers/' + String(t.id || 'row-' + i), label:'Teacher: ' + t.name }));
  body.innerHTML = `<div class="panel"><h2>Photos and ID documents</h2><div class="panel-sub">Images or PDF, up to 5 MB. Stored privately. Change the school logo under School Info.</div>
    <select id="fsWho"><option value="">Choose a pupil or teacher</option>${people.map(p => `<option value="${escAttr(p.path)}">${escAttr(p.label)}</option>`).join('')}</select>
    <select id="fsType"><option value="photo">Photo</option><option value="id-document">ID document</option></select>
    <input type="file" id="fsFile" accept="image/png,image/jpeg,image/webp,application/pdf"> <button class="btn sm" id="fsUpload">Upload</button><div id="fsList" style="margin-top:12px;"></div></div>`;
  const who = document.getElementById('fsWho'), box = document.getElementById('fsList');
  const list = async () => {
    box.innerHTML = '';
    if(!who.value) return;
    const folder = who.value;
    for(const f of must(await supabase.storage.from('school-files').list(folder))){
      const b = document.createElement('button'); b.className = 'btn line sm'; b.textContent = 'Open ' + f.name;
      b.onclick = async () => window.open(must(await supabase.storage.from('school-files').createSignedUrl(folder + '/' + f.name, 60)).signedUrl, '_blank');
      box.appendChild(b);
    }
  };
  who.onchange = () => list().catch(e => alert(e.message));
  document.getElementById('fsUpload').onclick = async () => {
    const f = document.getElementById('fsFile').files[0];
    if(!who.value || !f) return alert('Choose a person and a file.');
    if(f.size > 5 * 1024 * 1024) return alert('The file is larger than 5 MB.');
    const ext = { 'image/png':'png', 'image/jpeg':'jpg', 'image/webp':'webp', 'application/pdf':'pdf' }[f.type];
    if(!ext) return alert('Use a PNG, JPG, WEBP or PDF file.');
    try { must(await supabase.storage.from('school-files').upload(`${who.value}/${document.getElementById('fsType').value}.${ext}`, f, { upsert:true, contentType:f.type })); alert('Uploaded.'); await list(); }
    catch(e){ alert('Upload failed: ' + e.message); }
  };
}
