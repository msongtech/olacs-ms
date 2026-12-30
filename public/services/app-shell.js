/* =====================================================================================
   DEVICE-LOCAL PAGE MEMORY — survives a refresh so you resume the same page (with
   freshly re-synced data) instead of always landing back on the dashboard. Login
   identity itself is now handled by real Supabase Authentication (see services/auth.js)
   which persists a real signed-in session on its own — no separate local session hack
   needed for that anymore.
===================================================================================== */
function _loadLocalPage(){
  try{ return localStorage.getItem('sms_local_page') || 'dashboard'; }catch(e){ return 'dashboard'; }
}
function _saveLocalPage(page){
  try{ localStorage.setItem('sms_local_page', page); }catch(e){}
}
function _loadLocalNavHistory(){
  try{
    const raw = localStorage.getItem('sms_nav_history');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(s=>s && s.page).slice(-40) : [];
  }catch(e){ return []; }
}
function _saveLocalNavHistory(){
  try{ localStorage.setItem('sms_nav_history', JSON.stringify((App.navHistory || []).slice(-40))); }catch(e){}
}
const NAV_STATE_KEYS = [
  'page','currentClass','search','bulkEdit','sort',
  'finTab','finCashTab','finProcTab','finInvTab','finPayTab','finGlTab','finBankBookAccount','finReconAccount','finReportKind','paymentStudentKey',
  'attDate','attRange','attStudentFilter','attFrom','attTo'
];
function _navStateSnapshot(){
  const snap = {};
  NAV_STATE_KEYS.forEach(k=>{
    if(App[k] !== undefined) snap[k] = (App[k] && typeof App[k] === 'object') ? JSON.parse(JSON.stringify(App[k])) : App[k];
  });
  return snap;
}
function _restoreNavState(snap){
  if(!snap) return;
  NAV_STATE_KEYS.forEach(k=>{
    if(snap[k] !== undefined) App[k] = (snap[k] && typeof snap[k] === 'object') ? JSON.parse(JSON.stringify(snap[k])) : snap[k];
  });
}
function _sameNavState(a,b){
  return !!a && !!b && JSON.stringify(a) === JSON.stringify(b);
}
function _setBackButtonState(){
  const btn = document.getElementById('appBackBtn');
  if(btn) btn.disabled = !(App.navHistory && App.navHistory.length);
}
function _pushNavHistory(snap){
  if(!snap || !snap.page) return;
  App.navHistory = App.navHistory || [];
  const last = App.navHistory[App.navHistory.length - 1];
  if(!_sameNavState(last, snap)){
    App.navHistory.push(snap);
    if(App.navHistory.length > 40) App.navHistory.shift();
  }
  _saveLocalNavHistory();
}

function _showAuthError(msg){
  const el = document.getElementById('authError');
  el.textContent = msg;
  el.style.display = 'block';
}
function _clearAuthError(){
  document.getElementById('authError').style.display = 'none';
}

async function _loadSettingsAndSubjects(){
  SETTINGS = await DB.get('settings', defaultSettings());
  normalizeRoleMenuSettings();
  ensureDefaultFeeStructures();
  normalizeAcademicLifecycleSettings();
  const savedSubjects = await DB.get('classSubjects', null);
  if(savedSubjects) CLASS_SUBJECTS = savedSubjects;
  applyTheme();
}

async function notifyPendingApprovals(){
  if(!App.session || !['Developer','Super Administrator','Administrator'].includes(App.session.role)) return;
  const waiting = Object.values(await DB.get('users', {})).filter(u => u.status === 'Pending Approval').length;
  if(waiting) setTimeout(()=> alert(`${waiting} new account(s) are waiting for approval. Open Settings > User Accounts.`), 600);
}

async function boot(){
  await FB.readyPromise();

  // Supabase requires a signed-in user for every read (see firestore.rules), so if
  // nobody is signed in yet there's nothing safe to fetch — attempting it here is what
  // used to throw a "Missing or insufficient permissions" error and raise the red
  // connection banner on the login screen itself, before anyone had even logged in.
  // The defaults already match this school's real branding, so the login screen looks
  // right either way; real settings are (re)loaded right after a successful sign-in.
  if(!FB.uid){
    SETTINGS = defaultSettings();
    applyTheme();
  }

  // By this point FB.readyPromise() has resolved, so FB.uid reflects whether Supabase
  // already has a real signed-in user restored from a previous session (Supabase
  // persists this itself across refreshes/reopens).
  if(FB.uid){
    await _loadSettingsAndSubjects();
    let result;
    try { result = await Auth.openProfile(FB.user); }
    catch(e){ result = { ok:false, error:'Could not open your account: ' + e.message }; }
    const profile = result.ok ? result.profile : null;
    if(profile){
      App.session = { name: profile.name, role: profile.role, uid: FB.uid, username: profile.username, status: profile.status, photo: profile.photo||'' };
      showApp(_loadLocalPage());
      FirebasePresence.init(App.session);
      notifyPendingApprovals();
      if(profile.status === 'Pending Approval'){
        setTimeout(()=> alert(profile.verificationPending
          ? `Your account is pending Administrator or Developer review because username/NRC availability could not be verified during registration. You're signed in as ${profile.role} for now.`
          : `Your request for "${profile.requestedRole}" access is awaiting approval from an Administrator. You're signed in as ${profile.role} for now.`), 400);
      }
      if(!profile.email) setTimeout(()=> openEmailMigrationModal(), profile.status === 'Pending Approval' ? 900 : 400);
    } else {
      document.getElementById('loginScreen').style.display = 'flex';
      setTimeout(()=> _showAuthError(result.error), 300);
    }
  } else {
    document.getElementById('loginScreen').style.display = 'flex';
  }

  // --- Login / Register tab toggle ---
  document.querySelectorAll('[data-authtab]').forEach(tab=>{
    tab.addEventListener('click', ()=>{
      const target = tab.dataset.authtab;
      document.querySelectorAll('[data-authtab]').forEach(t=>{
        const active = t.dataset.authtab===target;
        t.classList.toggle('active', active);
        t.style.borderBottomColor = active ? 'var(--maroon)' : 'transparent';
        t.style.color = active ? '' : 'var(--ink-soft)';
      });
      document.getElementById('authLoginPane').style.display = target==='login' ? 'block':'none';
      document.getElementById('authRegisterPane').style.display = target==='register' ? 'block':'none';
      _clearAuthError();
    });
  });

  document.getElementById('loginBtn').onclick = async ()=>{
    _clearAuthError();
    const username = document.getElementById('loginUsername').value;
    const password = document.getElementById('loginPassword').value;
    const btn = document.getElementById('loginBtn');
    btn.disabled = true; btn.textContent = 'Logging in…';
    let result;
    try { result = await Auth.login({ username, password }); }
    catch(e){ result = { ok:false, error:'Login failed: ' + e.message }; }
    btn.disabled = false; btn.textContent = 'Log in';
    if(!result.ok){ _showAuthError(result.error); return; }
    await _loadSettingsAndSubjects();
    App.session = { name: result.profile.name, role: result.profile.role, uid: result.profile.uid, username: result.profile.username, status: result.profile.status };
    document.getElementById('loginScreen').style.display = 'none';
    showApp(); notifyPendingApprovals();
    FirebasePresence.init(App.session);
    if(result.profile.status === 'Pending Approval'){
      setTimeout(()=> alert(result.profile.verificationPending
        ? `Your account is pending Administrator or Developer review because username/NRC availability could not be verified during registration. You're signed in as ${result.profile.role} for now.`
        : `Your request for "${result.profile.requestedRole}" access is awaiting approval from an Administrator. You're signed in as ${result.profile.role} for now.`), 400);
    }
    if(result.needsEmailMigration) setTimeout(()=> openEmailMigrationModal(), result.profile.status === 'Pending Approval' ? 900 : 400);
  };

  document.getElementById('googleBtn').onclick = async ()=>{
    _clearAuthError();
    const result = await Auth.loginWithGoogle();
    if(!result.ok) _showAuthError(result.error);
  };
  const oauthError = new URLSearchParams(location.hash.slice(1) || location.search).get('error_description');
  if(oauthError) setTimeout(()=> _showAuthError('Google sign-in failed: ' + oauthError), 400);

  document.getElementById('registerBtn').onclick = async ()=>{
    _clearAuthError();
    const name = document.getElementById('regName').value;
    const username = document.getElementById('regUsername').value;
    const email = document.getElementById('regEmail').value;
    const password = document.getElementById('regPassword').value;
    const confirmPassword = document.getElementById('regPasswordConfirm').value;
    const role = document.getElementById('regRole').value;
    const dob = document.getElementById('regDob').value;
    const nrc = document.getElementById('regNrc').value;
    const btn = document.getElementById('registerBtn');
    btn.disabled = true; btn.textContent = 'Creating account…';
    const result = await Auth.register({ name, username, email, password, confirmPassword, role, dob, nrc });
    btn.disabled = false; btn.textContent = 'Create account';
    if(!result.ok){ _showAuthError(result.error); return; }
    await _loadSettingsAndSubjects();
    App.session = { name: result.profile.name, role: result.profile.role, uid: result.profile.uid, username: result.profile.username, status: result.profile.status };
    document.getElementById('loginScreen').style.display = 'none';
    showApp();
    FirebasePresence.init(App.session);
    if(result.isFirstEver) setTimeout(()=> alert('You are the first account created on this system, so you have automatically been made an Administrator.'), 400);
    else if(result.verificationPending) setTimeout(()=> alert('Your account was created, but username/NRC availability could not be verified. An Administrator or Developer must review the submitted details from Settings → User Accounts. You are signed in with Teacher access for now.'), 400);
    else if(result.needsApproval) setTimeout(()=> alert(`Your account was created. Access to "${role}" needs approval from an existing Administrator — you're signed in as Teacher for now.`), 400);
  };

  const fpLink = document.getElementById('forgotPasswordLink');
  if(fpLink) fpLink.onclick = (e)=>{ e.preventDefault(); openForgotPasswordModal(); };
}

/* =====================================================================================
   FORGOT PASSWORD — two ways in, shown as tabs:
   1) Email me a link — resolves the username to a real email via username_index and
      lets Supabase's own servers send a genuine password-reset link, free, no Cloud
      Function involved. Works for any account that has a real email on file.
   2) Ask an Administrator — the older manual fallback (DOB/NRC check by an approver),
      for accounts with no real email on file yet, or if the email isn't arriving.
===================================================================================== */
function openForgotPasswordModal(tab){
  tab = tab || 'email';
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Forgot your password?</h3><div class="sub">Choose how you'd like to recover access.</div></div><button class="modal-close" id="fpClose">&times;</button></div>
    <div class="modal-body">
      <div style="display:flex;border-bottom:1px solid var(--line);margin-bottom:14px;">
        <div data-fptab="email" style="flex:1;text-align:center;padding:8px;cursor:pointer;font-size:13px;font-weight:600;border-bottom:2px solid ${tab==='email'?'var(--maroon)':'transparent'};color:${tab==='email'?'':'var(--ink-soft)'};">Email me a link</div>
        <div data-fptab="admin" style="flex:1;text-align:center;padding:8px;cursor:pointer;font-size:13px;font-weight:600;border-bottom:2px solid ${tab==='admin'?'var(--maroon)':'transparent'};color:${tab==='admin'?'':'var(--ink-soft)'};">Ask an Administrator</div>
      </div>
      <div id="fpTabBody"></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('fpClose').onclick = closeModal;
  document.querySelectorAll('[data-fptab]').forEach(el=> el.onclick = ()=> openForgotPasswordModal(el.dataset.fptab));
  if(tab==='email') _renderFpEmailTab(); else _renderFpAdminTab();
}

function _renderFpEmailTab(){
  const body = document.getElementById('fpTabBody');
  body.innerHTML = `
    <div class="field"><label>Username</label><input type="text" id="fpUsername2" placeholder="your username"></div>
    <div class="login-note" style="margin:-4px 0 10px;">If this username has a real email on file, we'll send a password reset link to it. Accounts created before email recovery was added won't have one yet — use "Ask an Administrator" instead.</div>
    <div id="fpError2" style="display:none;background:#7A2020;color:#fff;font-size:12px;padding:8px 10px;border-radius:8px;margin:10px 0;"></div>
    <div class="modal-actions"><button class="btn line sm" id="fpCancelBtn2">Cancel</button><button class="btn sm" id="fpSendBtn2">Send reset link</button></div>`;
  document.getElementById('fpCancelBtn2').onclick = closeModal;
  document.getElementById('fpSendBtn2').onclick = async ()=>{
    const username = document.getElementById('fpUsername2').value.trim();
    const errEl = document.getElementById('fpError2');
    errEl.style.display = 'none';
    if(!username){ errEl.textContent = 'Please enter your username.'; errEl.style.display = 'block'; return; }
    const btn = document.getElementById('fpSendBtn2');
    btn.disabled = true; btn.textContent = 'Sending…';
    await Auth.sendNativePasswordReset({ username });
    btn.disabled = false; btn.textContent = 'Send reset link';
    document.getElementById('modalCard').innerHTML = `
      <div class="modal-head"><div><h3>Check your email</h3></div><button class="modal-close" id="fpDoneClose">&times;</button></div>
      <div class="modal-body">
        <div class="panel-sub">If "${escAttr(username)}" has a real email on file, a password reset link was just sent to it — open it and follow the instructions there to set a new password. Nothing arrives? The account may not have an email on file yet — use "Ask an Administrator" instead.</div>
        <div class="modal-actions"><button class="btn sm" id="fpDoneBtn">Close</button></div>
      </div>`;
    document.getElementById('fpDoneBtn').onclick = closeModal;
    document.getElementById('fpDoneClose').onclick = closeModal;
  };
}

function _renderFpAdminTab(){
  const body = document.getElementById('fpTabBody');
  body.innerHTML = `
    <div class="field"><label>Username</label><input type="text" id="fpUsername" placeholder="your username"></div>
    <div class="field"><label>Date of birth</label><input type="date" id="fpDob"></div>
    <div class="field"><label>NRC number</label><input type="text" id="fpNrc" placeholder="e.g. 123456/78/1"></div>
    <div class="login-note" style="margin:-4px 0 10px;">These must match what you entered when you registered — the approver uses them to confirm it's really you before setting a new password.</div>
    <div class="field"><label>Note (optional)</label><input type="text" id="fpNote" placeholder="anything the Administrator should know"></div>
    <div id="fpError" style="display:none;background:#7A2020;color:#fff;font-size:12px;padding:8px 10px;border-radius:8px;margin:10px 0;"></div>
    <div class="modal-actions"><button class="btn line sm" id="fpCancelBtn">Cancel</button><button class="btn sm" id="fpSendBtn">Send request</button></div>`;
  document.getElementById('fpCancelBtn').onclick = closeModal;
  document.getElementById('fpSendBtn').onclick = async ()=>{
    const username = document.getElementById('fpUsername').value.trim();
    const dob = document.getElementById('fpDob').value;
    const nrc = document.getElementById('fpNrc').value.trim();
    const note = document.getElementById('fpNote').value.trim();
    const errEl = document.getElementById('fpError');
    errEl.style.display = 'none';
    if(!username){ errEl.textContent = 'Please enter your username.'; errEl.style.display = 'block'; return; }
    if(!dob || !nrc){ errEl.textContent = 'Please enter your date of birth and NRC number so an approver can verify it\u2019s you.'; errEl.style.display = 'block'; return; }
    const btn = document.getElementById('fpSendBtn');
    btn.disabled = true; btn.textContent = 'Sending…';
    const result = await Auth.submitPasswordResetRequest({ username, dob, nrc, note });
    btn.disabled = false; btn.textContent = 'Send request';
    if(!result.ok){ errEl.textContent = result.error; errEl.style.display = 'block'; return; }
    document.getElementById('modalCard').innerHTML = `
      <div class="modal-head"><div><h3>Request sent</h3></div><button class="modal-close" id="fpDoneClose">&times;</button></div>
      <div class="modal-body">
        <div class="panel-sub">An Administrator will set a new password for "${escAttr(username)}" and let you know what it is.</div>
        <div class="modal-actions"><button class="btn sm" id="fpDoneBtn">Close</button></div>
      </div>`;
    document.getElementById('fpDoneBtn').onclick = closeModal;
    document.getElementById('fpDoneClose').onclick = closeModal;
  };
}

/* =====================================================================================
   EMAIL MIGRATION — a one-time nudge for accounts created before real-email recovery
   existed. Skippable (they can dismiss and keep using the DOB/NRC admin-approval path),
   but shown again on future logins until they add one, since it's the safer/faster
   recovery method.
===================================================================================== */
function openEmailMigrationModal(){
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Add a recovery email</h3><div class="sub">Your account was created before email-based password recovery existed — add a real email now so you can reset your own password in future without needing an Administrator.</div></div><button class="modal-close" id="emClose">&times;</button></div>
    <div class="modal-body">
      <div class="field"><label>Email address</label><input type="email" id="emEmail" autocomplete="email" placeholder="you@example.com"></div>
      <div id="emError" style="display:none;background:#7A2020;color:#fff;font-size:12px;padding:8px 10px;border-radius:8px;margin:10px 0;"></div>
      <div class="modal-actions"><button class="btn line sm" id="emSkipBtn">Skip for now</button><button class="btn sm" id="emSaveBtn">Save email</button></div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('emClose').onclick = closeModal;
  document.getElementById('emSkipBtn').onclick = closeModal;
  document.getElementById('emSaveBtn').onclick = async ()=>{
    const newEmail = document.getElementById('emEmail').value.trim();
    const errEl = document.getElementById('emError');
    errEl.style.display = 'none';
    const btn = document.getElementById('emSaveBtn');
    btn.disabled = true; btn.textContent = 'Saving…';
    const result = await Auth.migrateEmail({ newEmail });
    btn.disabled = false; btn.textContent = 'Save email';
    if(!result.ok){ errEl.textContent = result.error; errEl.style.display = 'block'; return; }
    closeModal();
    alert('Email saved. You can now use "Forgot your password? → Email me a link" if you ever need to reset your password.');
  };
}

const DEFAULT_TABLE_APPEARANCE = {borderColor:'#E7DCC8', borderWidth:1, fontSize:12, fontWeight:400, rowSpacing:6, reportCardOrientation:'portrait'};
function applyTableAppearance(config){
  config = Object.assign({}, DEFAULT_TABLE_APPEARANCE, config || {});
  const root = document.documentElement;
  const validColor = /^#[0-9a-f]{6}$/i.test(String(config.borderColor||'')) ? config.borderColor : DEFAULT_TABLE_APPEARANCE.borderColor;
  const borderWidth = Math.max(0, Math.min(4, Number(config.borderWidth) || 0));
  const fontSize = Math.max(9, Math.min(18, Number(config.fontSize) || DEFAULT_TABLE_APPEARANCE.fontSize));
  const fontWeight = Math.max(300, Math.min(700, Math.round((Number(config.fontWeight)||DEFAULT_TABLE_APPEARANCE.fontWeight)/100)*100));
  const rowSpacing = Math.max(2, Math.min(18, Number(config.rowSpacing) || DEFAULT_TABLE_APPEARANCE.rowSpacing));
  root.style.setProperty('--app-table-border-color', validColor);
  root.style.setProperty('--app-table-border-width', borderWidth+'px');
  root.style.setProperty('--app-table-font-size', fontSize+'px');
  root.style.setProperty('--app-table-font-weight', String(fontWeight));
  root.style.setProperty('--app-table-row-spacing', rowSpacing+'px');
  document.body.classList.toggle('report-card-landscape', config.reportCardOrientation==='landscape');
}
function defaultSettings(){
  return {
    schoolName:'Handmaid Sisters', motto:'Our Lady of Annunciation Convent School',
    address:'Lusaka, Zambia', phone:'', email:'', website:'', logoDataUrl:'',
    reportHeader:'', reportFooter:'', principalName:'', headTeacherName:'',
    signatureImg:'', stampImg:'',
    theme:{primary:'#6E1F2B', secondary:'#B9902E', font:'Inter', mode:'light', tableAppearance:{...DEFAULT_TABLE_APPEARANCE}, cardThemes:{
      attendance:{lightBackground:'#FFFFFF', darkBackground:'#202A3C', accent:'#2F5FB3', border:'#DCE5F2'},
      dashboard:{lightBackground:'#FFFDF8', darkBackground:'#2B211D', accent:'#6E1F2B', border:'#E7DCC8'},
      intelligence:{lightBackground:'#FFFFFF', darkBackground:'#2B211D', accent:'#3D6C86', border:'#D9E4E9'}
    }},
    academicYear:'2026',
    academicYears: [{id:'ay_2026', name:'2026', status:'active'}],
    appVersion: SMS_APP_VERSION,
    schemaVersion: SMS_SCHEMA_VERSION,
    gradingGroups: JSON.parse(JSON.stringify(DEFAULT_GRADING_GROUPS)),
    roleMenu: JSON.parse(JSON.stringify(DEFAULT_ROLE_MENU)),
    customClasses: [],
    archivedClasses: [],
    classSections: {},
    sections: [],
    disabledSubjects: {},
    subjectFullNames: {},
     defaultFeeStructures: { nursery:[], primary:[] },
     documentStorage: {source:'googleDrive', rootPath:'school-supporting-documents', folderUrl:'', folderName:'School supporting documents'},
     promotionRules:'', footerCredit:'Developed by SonGwe'
  };
}
function applyTheme(){
  const t = SETTINGS.theme || {};
  applyTableAppearance(t.tableAppearance);
  document.documentElement.style.setProperty('--maroon', t.primary || '#6E1F2B');
  document.documentElement.style.setProperty('--gold', t.secondary || '#B9902E');
  document.documentElement.classList.toggle('dark', t.mode === 'dark');
  const cardDefaults = {
    attendance:{lightBackground:'#FFFFFF', darkBackground:'#202A3C', accent:'#2F5FB3', border:'#DCE5F2'},
    dashboard:{lightBackground:'#FFFDF8', darkBackground:'#2B211D', accent:'#6E1F2B', border:'#E7DCC8'},
    intelligence:{lightBackground:'#FFFFFF', darkBackground:'#2B211D', accent:'#3D6C86', border:'#D9E4E9'}
  };
  const luminance = (hex)=>{
    const raw = String(hex||'').replace('#','');
    if(!/^[0-9a-f]{6}$/i.test(raw)) return 1;
    const rgb = [0,2,4].map(i=>parseInt(raw.slice(i,i+2),16)/255).map(v=>v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4));
    return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
  };
  const readable = (hex)=>luminance(hex) > .179 ? '#172033' : '#FFFFFF';
  const cardThemes = t.cardThemes || {};
  Object.keys(cardDefaults).forEach(key=>{
    const cfg = Object.assign({}, cardDefaults[key], cardThemes[key] || {});
    const bg = t.mode === 'dark' ? cfg.darkBackground : cfg.lightBackground;
    document.documentElement.style.setProperty(`--card-${key}-bg`, bg || cardDefaults[key].lightBackground);
    document.documentElement.style.setProperty(`--card-${key}-border`, cfg.border || cardDefaults[key].border);
    document.documentElement.style.setProperty(`--card-${key}-accent`, cfg.accent || cardDefaults[key].accent);
    document.documentElement.style.setProperty(`--card-${key}-text`, readable(bg));
    document.documentElement.style.setProperty(`--card-${key}-accent-text`, readable(cfg.accent));
  });
  document.body.style.fontFamily = (t.font||'Inter') + ', sans-serif';
  document.getElementById('crestSchool').textContent = SETTINGS.schoolName || 'Handmaid Sisters';
  document.getElementById('crestMark').textContent = (SETTINGS.schoolName||'HS').split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();
  const foot = document.getElementById('sidebarFoot');
  foot.textContent = SETTINGS.footerCredit || 'Developed by SonGwe';
  foot.style.cursor = 'pointer';
  foot.title = 'Developer Backend';
  foot.onclick = ()=>{
    if(App.session && ['Developer','Super Administrator'].includes(App.session.role)) goPage('devbackend');
    else alert('Developer Backend is restricted to the Developer role.');
  };
}

async function showApp(startPage){
  document.getElementById('appShell').style.display = 'flex';
  App.navHistory = _loadLocalNavHistory();
  let meta = await DB.get('db:meta', null);
  if(!meta){
    const year = activeAcademicYear();
    const t0 = { id:'term_'+Date.now(), name:'Term 1 - ' + year.name, academicYearId:year.id, academicYear:year.name, createdAt: Date.now(), archived:false };
    meta = { terms:[t0], currentTermId:t0.id };
    await DB.set('db:meta', meta);
  }
  App.terms = meta.terms; App.currentTermId = meta.currentTermId;
  App.terms.forEach(t=>{
    if(!t.academicYearId){
      t.academicYearId = termAcademicYearId(t);
      t.academicYear = termAcademicYearName(t);
    }
  });
  buildSidebar();
  wireTopbar();
  if(typeof mountCommsWidget === 'function') mountCommsWidget();
  await goPage(startPage || 'dashboard', {replace:true});
}

/* =====================================================================================
   SIDEBAR / NAV
===================================================================================== */
function buildSidebar(){
  const su = document.getElementById('sideUser');
  su.innerHTML = `<b>${App.session.name}</b>${App.session.role}<span class="role-pill">${App.session.role}</span>`;

  const sel = document.getElementById('termSelect');
  sel.innerHTML = App.terms.map(t=>`<option value="${t.id}" ${t.id===App.currentTermId?'selected':''}>${t.name}</option>`).join('');
  sel.onchange = async ()=>{
    App.currentTermId = sel.value;
    const selectedTerm = (App.terms||[]).find(t=>t.id===sel.value);
    if(selectedTerm){
      App.attAcademicYearFilter = termAcademicYearId(selectedTerm);
      App.attTermFilter = selectedTerm.id;
    }
    App.attSelectedPupils = null;
    App.attSelectedRegisters = [];
    App.paSelectedRows = null;
    await DB.set('db:meta', {terms:App.terms, currentTermId:App.currentTermId});
    goPage(App.page);
  };
  App.collapsedGroups = App.collapsedGroups || {};
  const groupsHtml = NAV_GROUPS.map(g=>{
    const items = g.items.filter(it => roleAllows(it.key));
    if(!items.length) return '';
    const hasActive = items.some(it=>App.page===it.key);
    if(g.collapsible){
      if(App.collapsedGroups[g.groupKey]===undefined) App.collapsedGroups[g.groupKey] = !hasActive;
    }
    const collapsed = g.collapsible && App.collapsedGroups[g.groupKey];
    return `${g.label? `<div class="nav-group-label${g.collapsible?' collapsible':''}" ${g.collapsible?`role="button" tabindex="0" aria-expanded="${!collapsed}" aria-controls="nav-group-${g.groupKey}" data-togglegroup="${g.groupKey}"`:''} style="${g.collapsible?'cursor:pointer;display:flex;align-items:center;justify-content:space-between;':''}">${g.label}${g.collapsible?`<span class="collapse-arrow" aria-hidden="true">${collapsed?'&#9656;':'&#9662;'}</span>`:''}</div>`:''}
    <ul ${g.collapsible?`id="nav-group-${g.groupKey}"`:''} class="nav-list" ${collapsed?'style="display:none;"':''}>
      ${items.map(it=>{
        if(it.key === 'secretarial'){
          const secretarialExpanded = !!App.secretarialNavExpanded || App.page === 'secretarial';
          return `<li class="nav-item secretarial-main-nav ${App.page===it.key?'active':''}" data-page="${it.key}" style="display:flex;align-items:center;justify-content:space-between;">
            <span style="display:flex;align-items:center;gap:8px;"><span class="ic">${it.ic}</span><span>${(SETTINGS.labels && SETTINGS.labels[it.key]) || it.label}</span></span>
            <span class="collapse-arrow" data-togglesecretarialnav="1" style="padding:2px 6px;" title="Show quick actions">${secretarialExpanded?'&#9662;':'&#9656;'}</span>
          </li>
          ${secretarialExpanded ? `<ul class="nav-list secretarial-subnav" style="padding-left:20px;">
            ${(typeof SECRETARIAL_QUICK_ACTIONS !== 'undefined' ? SECRETARIAL_QUICK_ACTIONS : []).filter(action=>typeof roleAllows!=='function' || typeof secretarialPermissionKey!=='function' || roleAllows(secretarialPermissionKey(action.key))).map(action=>{
              const linkedModule = typeof secModule === 'function' ? secModule(action.key) : null;
              const active = (linkedModule && linkedModule.page && App.page===linkedModule.page) || (App.page==='secretarial' && App.secretarialSection===action.key);
              return `<li class="nav-item ${active?'active':''}" data-secretarial-nav="${action.key}" style="font-size:12px;">
                <span class="ic">${action.ic}</span><span>${action.label}</span>
              </li>`;
             }).join('')}
            ${typeof secretarialReportNavMarkup === 'function' ? secretarialReportNavMarkup() : ''}
          </ul>` : ''}`;
        }
        return `<li class="nav-item ${App.page===it.key?'active':''}" data-page="${it.key}" style="display:flex;align-items:center;justify-content:space-between;">
          <span style="display:flex;align-items:center;gap:8px;"><span class="ic">${it.ic}</span><span>${(SETTINGS.labels && SETTINGS.labels[it.key]) || it.label}</span></span>
        </li>${it.key === 'attendance' ? `<li class="nav-item nav-sub-item" data-attendance-shortcut="mark" role="button" tabindex="0" style="padding-left:34px;font-size:12px;">Mark Register</li>
          <li class="nav-item nav-sub-item" data-attendance-shortcut="history" role="button" tabindex="0" style="padding-left:34px;font-size:12px;">Register History</li>` : ''}`;
      }).join('')}
    </ul>`;
  }).join('');
  document.getElementById('navGroups').innerHTML = groupsHtml;
  const secretarialDockToggle = document.querySelector('[data-sec-report-quick-dock-toggle]');
  if(secretarialDockToggle){
    const secretarialActive = App.page === 'secretarial';
    secretarialDockToggle.classList.toggle('active', secretarialActive);
    secretarialDockToggle.setAttribute('aria-hidden', secretarialActive ? 'false' : 'true');
  }
  document.querySelectorAll('[data-togglegroup]').forEach(el=>{
    const toggleGroup = ()=>{
      const k = el.dataset.togglegroup;
      App.collapsedGroups[k] = !App.collapsedGroups[k];
      buildSidebar();
    };
    el.addEventListener('click', toggleGroup);
    el.addEventListener('keydown', e=>{
      if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); toggleGroup(); }
    });
  });
  document.querySelectorAll('[data-togglesecretarialnav]').forEach(el=> el.addEventListener('click', (e)=>{
    e.stopPropagation();
    App.secretarialNavExpanded = !App.secretarialNavExpanded;
    buildSidebar();
  }));
  document.querySelectorAll('[data-togglesecretarialreportsnav]').forEach(el=> el.addEventListener('click', (e)=>{
    e.stopPropagation();
    App.secretarialReportsNavExpanded = !(App.secretarialReportsNavExpanded !== false);
    buildSidebar();
  }));
  document.querySelectorAll('[data-secretarial-nav]').forEach(el=> el.addEventListener('click', ()=>{
    const key = el.dataset.secretarialNav || 'dashboard';
    const module = typeof secModule === 'function' ? secModule(key) : null;
    if(module && module.page){
      App.secretarialSection = 'dashboard';
      goPage(module.page);
    } else {
      App.secretarialSection = key;
      goPage('secretarial');
    }
    App.secretarialNavExpanded = true;
    if(window.innerWidth <= 860) document.getElementById('sidebar').classList.remove('mobile-open');
  }));
  document.querySelectorAll('[data-secretarial-report-nav]').forEach(el=> el.addEventListener('click', ()=>{
    const key = el.dataset.secretarialReportNav;
    App.secretarialReportsNavExpanded = true;
    if(key==='reportBuilder'){
      App.secretarialSection = 'officeReports';
      goPage('secretarial').then(()=>{ if(typeof openSecretarialReportBuilder==='function') openSecretarialReportBuilder(); });
    }else{
      App.secretarialSection = key;
      goPage('secretarial');
    }
    if(window.innerWidth <= 860) document.getElementById('sidebar').classList.remove('mobile-open');
  }));
  document.querySelectorAll('.nav-item[data-page]').forEach(el=>{
    el.addEventListener('click', ()=>{
      if(el.dataset.page === 'logout') return doLogout();
      if(el.dataset.page === 'secretarial'){
        App.secretarialSection = 'dashboard';
        App.secretarialNavExpanded = true;
      }
      App.bulkEdit = false;
      goPage(el.dataset.page);
      if(window.innerWidth <= 860) document.getElementById('sidebar').classList.remove('mobile-open');
    });
  });
  document.querySelectorAll('[data-attendance-shortcut]').forEach(el=>{
    const openShortcut = ()=>{
      const targetId = el.dataset.attendanceShortcut === 'mark' ? 'attRegisterEntry' : 'attHistory';
      goPage('attendance').then(()=>{
        const target = document.getElementById(targetId);
        if(target){ target.scrollIntoView({behavior:'smooth', block:'start'}); target.classList.add('att-shortcut-focus'); setTimeout(()=>target.classList.remove('att-shortcut-focus'), 1300); }
      });
      if(window.innerWidth <= 860) document.getElementById('sidebar').classList.remove('mobile-open');
    };
    el.addEventListener('click', openShortcut);
    el.addEventListener('keydown', e=>{ if(e.key==='Enter' || e.key===' '){ e.preventDefault(); openShortcut(); } });
  });
}

async function doLogout(){
  if(typeof destroyCommsWidget === 'function') destroyCommsWidget();
  await logAction(`${App.session.name} logged out`);
  await FirebasePresence.teardown();
  await Auth.logout();
  App.session = null;
  App.navHistory = [];
  _saveLocalNavHistory();
  _setBackButtonState();
  document.getElementById('appShell').style.display = 'none';
  document.getElementById('loginScreen').style.display = 'flex';
  document.getElementById('loginUsername').value = '';
  document.getElementById('loginPassword').value = '';
}

function wireTopbar(){
  const backBtn = document.getElementById('appBackBtn');
  if(backBtn) backBtn.onclick = async ()=>{
    App.navHistory = App.navHistory || [];
    const previous = App.navHistory.pop();
    _saveLocalNavHistory();
    if(previous && previous.page) await goPage(previous.page, {restoreState:previous, replace:true});
    else _setBackButtonState();
  };
  _setBackButtonState();
  document.getElementById('hamburgerBtn').onclick = ()=>{
    const sb = document.getElementById('sidebar');
    if(window.innerWidth <= 860) sb.classList.toggle('mobile-open');
    else sb.classList.toggle('collapsed');
  };
  const gs = document.getElementById('globalSearch');
  gs.value = App.search;
  gs.oninput = ()=>{
    const value = gs.value;
    rerenderPreservingInput(gs, ()=>{ App.search = value; return renderCurrentPage(); }, '#globalSearch');
  };
  renderTopbarProfile();
  wireSwipeGestures();
}

/* =====================================================================================
   USER PROFILE — photo top-right of the topbar; clicking it opens the signed-in user's
   own profile (view + edit). Editing is limited to the logged-in user's own record.
===================================================================================== */
function renderTopbarProfile(){
  const box = document.getElementById('topbarProfile');
  if(!box || !App.session) return;
  const initials = (App.session.name||'?').split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();
  box.innerHTML = `${App.session.photo? `<img class="avatar" src="${App.session.photo}">` : `<div class="avatar-fallback">${initials}</div>`}`;
  box.onclick = openMyProfileModal;
}


async function openMyProfileModal(){
  const users = await DB.get('users', {});
  const profile = users[App.session.uid] || {};
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>My Profile</h3><div class="sub">${App.session.role}</div></div><button class="modal-close" id="mpClose">&times;</button></div>
    <div class="modal-body">
      <div class="img-upload-row" style="margin-bottom:14px;"><img class="img-preview" id="mpPhotoPreview" src="${App.session.photo||''}"><input type="file" accept="image/*" id="mpPhotoInput"></div>
      <div class="field-grid">
        <div class="field"><label>Full name</label><input id="mpName" value="${escAttr(profile.name||App.session.name||'')}"></div>
        <div class="field"><label>Phone</label><input id="mpPhone" value="${escAttr(profile.phone||'')}"></div>
        <div class="field"><label>Email</label><input id="mpEmail" value="${escAttr(profile.email||'')}"></div>
        <div class="field"><label>Username</label><input value="${escAttr(App.session.username||'')}" disabled></div>
      </div>
      <div class="empty-note">&#8505;&nbsp; Role and account status are managed by an administrator under Settings &rarr; Users, not here.</div>
      <div class="modal-actions">
        <button class="btn line sm" id="mpCancel">Cancel</button>
        <button class="btn sm" id="mpSave">Save profile</button>
      </div>
    </div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  optionalChangeTarget('mpPhotoInput').onchange = e=> readImgToPreview(e,'mpPhotoPreview');
  document.getElementById('mpClose').onclick = closeModal;
  document.getElementById('mpCancel').onclick = closeModal;
  document.getElementById('mpSave').onclick = async ()=>{
    const name = document.getElementById('mpName').value.trim();
    if(!name){ alert('Please enter your name.'); return; }
    profile.name = name; profile.phone = document.getElementById('mpPhone').value.trim(); profile.email = document.getElementById('mpEmail').value.trim();
    const photoSrc = document.getElementById('mpPhotoPreview').src;
    if(photoSrc.startsWith('data:')) profile.photo = photoSrc;
    users[App.session.uid] = profile;
    await DB.set('users', users);
    App.session.name = profile.name; App.session.photo = profile.photo || App.session.photo;
    await logAction(`${App.session.name} updated their profile`);
    closeModal(); buildSidebar(); renderTopbarProfile();
    alert('Profile updated.');
  };
}

function wireSwipeGestures(){
  let touchStartX = null, touchStartY = null;
  const sb = document.getElementById('sidebar');
  document.body.addEventListener('touchstart', (e)=>{
    if(window.innerWidth > 860) return;
    touchStartX = e.touches[0].clientX; touchStartY = e.touches[0].clientY;
  }, {passive:true});
  document.body.addEventListener('touchend', (e)=>{
    if(window.innerWidth > 860 || touchStartX===null) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if(Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)*1.5){
      if(dx < 0) sb.classList.remove('mobile-open');           // swipe left: hide
      else if(dx > 0 && touchStartX < 40) sb.classList.add('mobile-open'); // swipe right from edge: reveal
    }
    touchStartX = null; touchStartY = null;
  }, {passive:true});
}

async function addTerm(){
  const year = activeAcademicYear();
  const sameYearTerms = (App.terms || []).filter(t=>termAcademicYearId(t) === year.id);
  const name = prompt('Enter Term Name:', 'Term ' + (sameYearTerms.length+1) + ' - ' + (year.name || SETTINGS.academicYear || '2026'));
  if(!name) return;
  const result = await createAcademicTerm(name, year.id);
  buildSidebar();
  goPage(App.page);
  alert(`Created ${result.term.name}. ${result.previous ? `Carried forward ${result.copied} enrollment record(s) from ${result.previous.name}.` : 'No previous term was found to carry forward from.'} Exams and scores were not copied.`);
}

const PAGE_TITLE = {
  dashboard:'Dashboard', finance:'Fees & Finance', financereports:'Financial Reports', financegl:'General Ledger', financecash:'Cash & Bank', procurement:'Procurement', inventory:'Inventory', assetmanagement:'Fixed Assets', financepayroll:'Payroll', enrollment:'Enrollment', examinations:'Exams', scoreentry:'Score Entry', markschedule:'Class Summary',
  reports:'Report Cards', masteranalysis:'Master Analysis', schoolintelligence:'School Intelligence', academicrecords:'Academic Records',
  attendance:'Attendance', pupilattendance:'Pupils Attendance', teachers:'Teachers', classes:'Classes', subjects:'Subjects',
  rankings:'Class Rankings', trends:'Performance Trends', promotion:'Student Promotion',
  subjectallocation:'Subject Allocation', teacherallocation:'Teacher Allocation', timetable:'Timetable', invigilation:'Invigilation Timetable',
  parents:'Parent Records', studenthistory:'Student History', secretarial:'Secretarial Office',
  notifications:'Notifications', comms:'Comms', liveserver:'Live Server', settings:'Settings', recovery:'Deleted Pupils', devbackend:'Developer Backend',
  rep_enrolled:'Enrolled Pupils', rep_register:'Pupil Register', rep_parents:'Parents (Report)', rep_academic:'Academic Reports',
  rep_attendance_pupils:'Pupil Attendance', rep_attendance_teachers:'Teacher Attendance', rep_teachers:'Teachers (Report)',
  rep_subjects:'Subjects (Report)', rep_classes:'Classes (Report)', rep_users:'Users'
};

async function goPage(page, opts){
  opts = opts || {};
  if(page === 'bulkScoreUpload') page = 'scoreentry';
  if(App.session && page !== 'logout' && !roleAllows(page)){
    alert('Your account does not have access to this section.');
    page = roleAllows('dashboard') ? 'dashboard' : 'logout';
    if(page === 'logout') return doLogout();
  }
  if(opts.restoreState){
    _restoreNavState(opts.restoreState);
    page = opts.restoreState.page || page;
  } else if(!opts.replace && App.page && App.page !== page) {
    _pushNavHistory(_navStateSnapshot());
  }
  if(page === 'bulkScoreUpload') page = 'scoreentry';
  const activeSidebarGroup = NAV_GROUPS.find(group=>group.collapsible && group.items.some(item=>item.key===page));
  if(activeSidebarGroup){
    App.collapsedGroups = App.collapsedGroups || {};
    App.collapsedGroups[activeSidebarGroup.groupKey] = false;
  }
  App.moduleTimeSpent = App.moduleTimeSpent || {};
  App.moduleVisitCount = App.moduleVisitCount || {};
  if(App.page && App._pageEnteredAt){
    const secs = (Date.now() - App._pageEnteredAt)/1000;
    App.moduleTimeSpent[App.page] = (App.moduleTimeSpent[App.page]||0) + secs;
  }
  App._pageEnteredAt = Date.now();
  App.moduleVisitCount[page] = (App.moduleVisitCount[page]||0) + 1;
  App.lastActivity = Date.now();
  App.page = page;
  _saveLocalPage(page);
  _setBackButtonState();
  FirebasePresence.touch(page);
  buildSidebar();
  document.getElementById('crumbPage').textContent = PAGE_TITLE[page] || page;
  await renderCurrentPage();
}
async function renderCurrentPage(){
  if(typeof mountCommsWidget === 'function') mountCommsWidget();
  let page = App.page;
  if(page === 'bulkScoreUpload'){
    page = 'scoreentry';
    App.page = page;
    _saveLocalPage(page);
  }
  if(App.session && page !== 'logout' && !roleAllows(page)){
    page = roleAllows('dashboard') ? 'dashboard' : 'logout';
    App.page = page;
    if(page === 'logout') return doLogout();
    _saveLocalPage(page);
    buildSidebar();
  }
  const main = document.getElementById('mainArea');
  if(main) main.dataset.page = page;
  if(PLACEHOLDER_PAGES[page]){ return renderPlaceholder(page); }
  const renderers = {
    dashboard: renderDashboard, finance: renderFinanceMainDepartment, financereports: renderFinanceReportsDepartment, financegl: renderFinanceGLDepartment, financecash: renderFinanceCashDepartment, procurement: renderFinanceProcurementDepartment, inventory: renderFinanceInventoryDepartment, assetmanagement: renderFinanceAssetsDepartment, financepayroll: renderFinancePayrollDepartment, enrollment: renderEnrollment, examinations: renderExaminations, scoreentry: renderScoreEntry,
    markschedule: renderMarkSchedule, reports: renderReports, masteranalysis: renderMasterAnalysis, schoolintelligence: renderSchoolIntelligence,
    academicrecords: renderAcademicRecords, attendance: renderAttendance, pupilattendance: renderPupilAttendance, teachers: renderTeachers,
    classes: renderClasses, subjects: renderSubjects, rankings: renderRankings, trends: renderTrends,
    promotion: renderPromotion, subjectallocation: renderSubjectAllocation, teacherallocation: renderTeacherAllocation,
    timetable: renderTimetable, invigilation: renderInvigilation, parents: renderParents,
    studenthistory: renderStudentHistory, secretarial: renderSecretarial, notifications: renderNotifications, comms: renderComms, liveserver: renderLiveServer,
    settings: renderSettings, recovery: renderRecovery, devbackend: renderDevBackend,
    rep_enrolled: renderReportEnrolledPupils, rep_register: renderReportPupilRegister, rep_parents: renderReportParents,
    rep_academic: renderReportAcademic, rep_attendance_pupils: renderReportAttendancePupils, rep_attendance_teachers: renderReportAttendanceTeachers,
    rep_teachers: renderReportTeachers, rep_subjects: renderReportSubjects, rep_classes: renderReportClasses, rep_users: renderReportUsers
  };
  const fn = renderers[page] || renderDashboard;
  try{
    await fn();
  }catch(err){
    console.error(`Error rendering "${page}":`, err);
    main.innerHTML = `
      <div class="page-head"><div><h1>${PAGE_TITLE[page] || 'Page'}</h1><div class="meta">Something went wrong loading this page</div></div></div>
      <div class="empty-note" style="background:#FBE7E7;">&#9888;&nbsp; This module hit an error and couldn't load: <code>${(err && err.message || String(err)).replace(/</g,'&lt;')}</code></div>
      <button class="btn sm" id="retryPageBtn">Try again</button>
    `;
    const retryBtn = document.getElementById('retryPageBtn');
    if(retryBtn) retryBtn.onclick = ()=> renderCurrentPage();
    return;
  }
  const fnote = document.createElement('div');
  fnote.className = 'footer-note';
  fnote.innerHTML = `<span style="cursor:pointer;text-decoration:underline dotted;" id="mainFooterCredit">${SETTINGS.footerCredit || 'Developed by SonGwe'}</span>`;
  main.appendChild(fnote);
  const mfc = document.getElementById('mainFooterCredit');
  if(mfc) mfc.onclick = ()=>{
    if(App.session && ['Developer','Super Administrator'].includes(App.session.role)) goPage('devbackend');
    else alert('Developer Backend is restricted to the Developer role.');
  };
}
function renderPlaceholder(page){
  const info = PLACEHOLDER_PAGES[page];
  document.getElementById('mainArea').innerHTML = `
    <div class="page-head"><div><h1>${info.title}</h1><div class="meta">Reserved module &mdash; not yet built</div></div></div>
    <div class="placeholder-box">
      <div class="pt">Coming soon</div>
      <div>${info.note}</div>
    </div>
  `;
}
