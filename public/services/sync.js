// ═══════════════════════════════════════════════════════════════
// FIREBASE.JS — École Songwe School Management System
// Supabase = all school data (one synced document) | Realtime DB = live presence
// Uses the classic Supabase "compat" SDK loaded via plain <script> tags in
// index.html — NOT the ES-module SDK. ES modules are blocked by the browser's CORS
// policy when a page is opened directly as a local file (file://...), which silently
// kills every Supabase/RTDB connection. Classic scripts have no such restriction and
// work identically whether the file is opened directly, served locally, or hosted.
// This build has no local/offline fallback by design — every read and write goes
// straight to Supabase. If Supabase is unreachable, the app says so clearly instead
// of silently working from stale local data.
// ═══════════════════════════════════════════════════════════════
(function () {
  'use strict';

  

  // Optional paid/server-side features are disabled by default. A reviewed future
  // deployment may set APP_FEATURE_FLAGS.cloudFunctions before this script loads.
  window.APP_FEATURE_FLAGS = Object.assign({ cloudFunctions: false, commsCloudFunctions: false }, window.APP_FEATURE_FLAGS || {});
  var OPTIONAL_CLOUD_FUNCTIONS_ENABLED = true;

  // Future implementation placeholder: Supabase Storage is intentionally not
  // loaded or initialized for the current subscription tier.

  // One Supabase collection/document holds the entire school's data — same idea as
  // PharmacyPOS's "pharma_store/main".
  var FS_COL = 'school_store';
  var FS_DOC = 'main';

  var _pushTimer = null, _heartbeat = null, _lastActivity = Date.now();
  var _readyCbs = [], _isReady = false;

  window.FB = {};
  window.FB.isOnline = false;
  window.FB.db = null;
  window.FB.rtdb = null;
  window.FB.storage = null;
  window.FB.analytics = null;
  window.FB.storageEnabled = false;
  window.FB.uid = null;
  window.FB.connectionError = null;
  window.FB.capabilities = _limitedCapabilities('Cloud Functions have not been checked yet.');

  FB.ready = function (cb) {
    if (_isReady) { try { cb(); } catch (e) {} }
    else { _readyCbs.push(cb); }
  };
  FB.readyPromise = function () {
    return new Promise(function (resolve) { FB.ready(resolve); });
  };
  FB.getCapabilities = function () {
    return window.FB.capabilities || _limitedCapabilities('Cloud Functions have not been checked yet.');
  };
  FB.detectCapabilities = function () {
    if (_capabilityPromise) return _capabilityPromise;
    if (!OPTIONAL_CLOUD_FUNCTIONS_ENABLED) {
      _capabilityPromise = Promise.resolve(_setCapabilities(_limitedCapabilities('Optional Cloud Functions are disabled by the app feature flag.')));
      return _capabilityPromise;
    }
    _capabilityPromise = _detectCapabilities();
    return _capabilityPromise;
  };
  function _fireReady() {
    _isReady = true;
    _readyCbs.forEach(function (cb) { try { cb(); } catch (e) {} });
    _readyCbs = [];
  }

  var _capabilityPromise = null;

  function _limitedCapabilities(reason) {
    return {
      mode: 'limited',
      cloudFunctions: false,
      adminPasswordReset: false,
      paymentAutomation: 'manual',
      automaticPaymentVerification: false,
      limitedFeatures: ['adminPasswordReset', 'automaticPaymentVerification', 'paymentWebhooks'],
      reason: reason || 'Cloud Functions are not available in this deployment.',
      checkedAt: null
    };
  }

  function _setCapabilities(caps) {
    window.FB.capabilities = Object.assign(_limitedCapabilities(), caps || {}, { checkedAt: Date.now() });
    document.dispatchEvent(new CustomEvent('fb-capabilities-changed', { detail: { capabilities: window.FB.capabilities } }));
    return window.FB.capabilities;
  }

  function _withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        reject(new Error('Cloud Functions capability check timed out.'));
      }, ms);
      promise.then(function (value) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(value);
      }).catch(function (err) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  async function _detectCapabilities() {
    if (!window.FB.functions) {
      return _setCapabilities(_limitedCapabilities('Supabase Functions SDK is not loaded.'));
    }
    try {
      var call = window.FB.functions.httpsCallable('runtimeCapabilities');
      var res = await _withTimeout(call({ requestedAt: Date.now() }), 5000);
      var data = (res && res.data) || {};
      var serverCaps = data.capabilities || {};
      return _setCapabilities(Object.assign({}, serverCaps, {
        mode: data.mode || 'cloud-functions',
        cloudFunctions: serverCaps.cloudFunctions !== false,
        reason: '',
        limitedFeatures: data.limitedFeatures || []
      }));
    } catch (err) {
      var msg = (err && err.message) || 'Cloud Functions are not deployed or not callable.';
      console.warn('[FB] Cloud Functions limited mode:', msg);
      return _setCapabilities(_limitedCapabilities(msg));
    }
  }

  function _showConnectionError(msg) {
    window.FB.connectionError = msg;
    console.error('[FB] ✗ ' + msg);
    var banner = document.getElementById('fbConnectionError');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'fbConnectionError';
      banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:#7A2020;color:#fff;padding:12px 18px;font:600 13px/1.4 Inter,sans-serif;text-align:center;';
      document.body.appendChild(banner);
    }
    banner.textContent = '⚠ Poor or no internet connection. Reconnect to save your work.';
  }

  // Removes the red banner. Called from every place a Supabase/RTDB operation
  // actually succeeds — not just the RTDB ".info/connected" transition — so a banner
  // raised by e.g. a permission error doesn't linger forever once things start working
  // again (RTDB may already have been "connected" the whole time, so that transition
  // alone never fires in a lot of real cases).
  function _clearConnectionError() {
    if (window.FB.connectionError === null) return;
    window.FB.connectionError = null;
    var banner = document.getElementById('fbConnectionError');
    if (banner) banner.remove();
  }

  FB.init = async function () {
    try {
      if (!window.supabase || !window.supabase.auth) throw new Error('Supabase did not load. Check your internet connection.');
      window.FB.db = firebase.firestore();
       window.FB.rtdb = firebase.database();
       // Future implementation placeholder: initialize Supabase Storage here
       // only after the subscription supports it and the SDK is restored.
       window.FB.storage = null;
      // Do not initialize the callable SDK unless the optional feature flag is on.
      var commsFunctionsEnabled = window.APP_FEATURE_FLAGS.commsCloudFunctions === true;
      window.FB.functions = (OPTIONAL_CLOUD_FUNCTIONS_ENABLED || commsFunctionsEnabled) && typeof firebase.functions === 'function' ? firebase.functions() : null;
      window.FB.isOnline = true;

      // Just observe auth state — do NOT auto sign in. A real account is created via
      // Auth.register()/Auth.login() (services/auth.js) using username+password. This
      // listener also fires again automatically after login/logout/registration, and on
      // page refresh restores whatever real account was already signed in (Supabase
      // persists this itself), so App.session can be rebuilt without asking to log in again.
      //
      // It's also the only safe place to start/stop the Supabase change listener below:
      // firestore.rules requires auth for every read of school_store, so that listener
      // must never be attached while signed out (it used to be attached unconditionally
      // here, which is why a fresh unauthenticated page load threw a permission-denied
      // error and raised the connection banner before login was even attempted).
      function _setUser(u) {
        window.FB.uid = u ? u.id : null;
        window.FB.user = u;
      }
      var first = await supabase.auth.getSession();
      _setUser(first.data.session && first.data.session.user);

      // Keep this callback synchronous: awaiting Supabase calls inside it can deadlock.
      supabase.auth.onAuthStateChange(function (event, session) {
        var u = session ? session.user : null;
        _setUser(u);
        if (u) _maybeStartChangeListener(); else _stopChangeListener();
        document.dispatchEvent(new CustomEvent('fb-auth-changed', { detail: { user: u } }));
        if (event === 'PASSWORD_RECOVERY') setTimeout(async function () {
          var pw = window.prompt('Enter your new password (at least 6 characters):');
          if (!pw) return;
          var res = await supabase.auth.updateUser({ password: pw });
          window.alert(res.error ? res.error.message : 'Password updated.');
        }, 0);
      });

      console.log('[FB] ✓ École Songwe — Supabase connected' + (window.FB.uid ? ' (signed in: ' + window.FB.uid + ')' : ' (not signed in)'));
      if (window.FB.uid) _maybeStartChangeListener();
      _startConnectionMonitor();
      FB.detectCapabilities();
      _fireReady();
    } catch (err) {
      _showConnectionError((err && err.message) || 'unknown error');
      window.FB.isOnline = false;
      _fireReady(); // still fire so callers don't hang forever waiting on a dead connection
    }
  };

  function _startConnectionMonitor() {
    try {
      firebase.database().ref('.info/connected').on('value', function (snap) {
        var wasOnline = window.FB.isOnline;
        window.FB.isOnline = !!snap.val();
        if (!wasOnline && window.FB.isOnline) _clearConnectionError();
      });
    } catch (e) { console.warn('[FB] Connection monitor:', e.message); }
  }

  const sync = TableSync.createTableSync({
    async selectAll(table, keys) {
      const page = async n => {
        let q = supabase.from(table).select('*');
        keys.forEach(k => { q = q.order(k); });
        const { data, error } = await q.range(n * 1000, n * 1000 + 999);
        if (error) throw error;
        return data;
      };
      // Large tables: fetch the following pages several at a time.
      const rows = await page(0);
      for (let n = 1, last = rows.length; last === 1000; n += 6) {
        const pages = await Promise.all([0, 1, 2, 3, 4, 5].map(i => page(n + i)));
        pages.forEach(p => rows.push(...p));
        last = pages[5].length;
      }
      return rows;
    },
    async save(ops) {
      const { error } = await supabase.rpc('save_changes', { ops });
      if (error) throw error;
    }
  });

  // Screens cache pupil lists in App.data; refresh those objects in place so a later save is not stale.
  function _refreshCache() {
    if (typeof App === 'undefined' || !App.data) return;
    for (const term in App.data) for (const ck in App.data[term]) {
      const list = App.data[term][ck];
      if (!Array.isArray(list)) continue;
      const old = new Map(list.map(s => [s.id || s.admNo || s.name, s]));
      const fresh = (DB.store[`students:${term}:${ck}`] || []).map(n => {
        const o = old.get(n.id || n.admNo || n.name);
        if (!o) return n;
        Object.keys(o).forEach(k => { if (!(k in n)) delete o[k]; });
        return Object.assign(o, n);
      });
      list.splice(0, list.length, ...fresh);
      DB.store[`students:${term}:${ck}`] = list;
    }
  }

  async function _reload() {
    const remote = await sync.pull();
    if (!remote) return false;
    _applyRemote(remote);
    DB.storeOwner = window.FB.uid;
    _refreshCache();
    return true;
  }

  // Callers that ask at the same moment share one download.
  let pulling = null;
  FB.pull = function () { return pulling || (pulling = _pull().finally(() => { pulling = null; })); };
  async function _pull() {
    if (typeof DB !== 'undefined' && DB.dataBridge) { await DB.dataBridge.ready(); return true; }
    try {
      if (!(await supabase.auth.getSession()).data.session) throw new Error('Sign in required.');
      const found = await _reload();
      if (found && !DB.store['db:meta']) { // accounts exist but the school is not set up yet
        const seed = emptySeed();
        Object.keys(seed).forEach(k => { if (k !== 'users' && !(DB.store[k] && DB.store[k].length)) DB.store[k] = seed[k]; });
        FB.scheduleSync();
      }
      window.FB.pullFailed = false;
      _clearConnectionError();
      return found;
    } catch (e) {
      window.FB.pullFailed = true;
      _showConnectionError('could not read school data (' + e.message + ')');
      return false;
    }
  };

  FB.push = async function () {
    if (typeof DB !== 'undefined' && DB.dataBridge) { await DB.dataBridge.flush(); return true; }
    if (_pushTimer) { clearTimeout(_pushTimer); _pushTimer = null; }
    if (!DB.store) return false;
    try {
      await sync.push(() => DB.store, window.FB.uid);
      _clearConnectionError();
      return true;
    } catch (e) {
      _showConnectionError('could not save (' + e.message + ')');
      if (e.code === '42501') { // not permitted: drop the rejected change so later saves still work
        alert('You do not have permission to make that change. It was not saved.');
        await _reload();
      } else {
        _pushTimer = setTimeout(FB.push, 10000);
      }
      return false;
    }
  };

  FB.scheduleSync = function () {
    if (typeof DB !== 'undefined' && DB.dataBridge) return;
    clearTimeout(_pushTimer);
    _pushTimer = setTimeout(function () { FB.push(); }, 600);
  };

  window.addEventListener('beforeunload', function () {
    if (_pushTimer) { clearTimeout(_pushTimer); _pushTimer = null; FB.push(); }
  });

  var _listenerStarted = false, _unsubChangeListener = null;
  var _remoteRenderIntervalMs = 3000;
  var _lastRemoteRenderAt = 0;
  var _remoteRenderTimer = null;
  var _remoteRenderPending = false;

  function _uiElementKey(root, element) {
    if (element === root) return { root: true };
    if (element.id) return { id: element.id };
    var dataAttrs = Array.from(element.attributes || []).filter(function (attr) { return attr.name.indexOf('data-') === 0; })
      .map(function (attr) { return [attr.name, attr.value]; }).sort(function (a,b) { return a[0].localeCompare(b[0]); });
    if (dataAttrs.length) {
      var occurrence = 0;
      var candidates = root.querySelectorAll(element.tagName.toLowerCase());
      for (var i = 0; i < candidates.length; i++) {
        if (candidates[i] === element) break;
        var candidateAttrs = Array.from(candidates[i].attributes || []).filter(function (attr) { return attr.name.indexOf('data-') === 0; })
          .map(function (attr) { return [attr.name, attr.value]; }).sort(function (a,b) { return a[0].localeCompare(b[0]); });
        if (JSON.stringify(candidateAttrs) === JSON.stringify(dataAttrs)) occurrence++;
      }
      return { tag: element.tagName, dataAttrs: dataAttrs, occurrence: occurrence };
    }
    var path = [];
    while (element && element !== root) {
      var parent = element.parentElement;
      if (!parent) return null;
      path.unshift(Array.prototype.indexOf.call(parent.children, element));
      element = parent;
    }
    return element === root ? { path: path } : null;
  }

  function _uiElementForKey(root, key) {
    if (!key) return null;
    if (key.root) return root;
    if (key.id) {
      var byId = document.getElementById(key.id);
      return byId && root.contains(byId) ? byId : null;
    }
    if (key.dataAttrs) {
      var matches = root.querySelectorAll(String(key.tag || '').toLowerCase());
      for (var i = 0, occurrence = 0; i < matches.length; i++) {
        var attrs = Array.from(matches[i].attributes || []).filter(function (attr) { return attr.name.indexOf('data-') === 0; })
          .map(function (attr) { return [attr.name, attr.value]; }).sort(function (a,b) { return a[0].localeCompare(b[0]); });
        if (JSON.stringify(attrs) !== JSON.stringify(key.dataAttrs)) continue;
        if (occurrence++ === key.occurrence) return matches[i];
      }
      return null;
    }
    var element = root;
    (key.path || []).forEach(function (index) {
      if (element) element = element.children[index] || null;
    });
    return element;
  }

  function _capturePageUiState() {
    var root = document.getElementById('mainArea');
    if (!root) return null;
    var active = document.activeElement;
    var controls = [];
    var toggles = [];
    root.querySelectorAll('input,select,textarea,[contenteditable="true"]').forEach(function (element) {
      if (element.type === 'file') return;
      var key = _uiElementKey(root, element);
      if (!key) return;
      var state = { key: key, tag: element.tagName, type: element.type || '', focused: element === active };
      if (element.isContentEditable) state.html = element.innerHTML;
      else if (element.tagName === 'SELECT' && element.multiple) state.values = Array.from(element.selectedOptions).map(function (option) { return option.value; });
      else if (element.type === 'checkbox' || element.type === 'radio') { state.value = element.value; state.checked = element.checked; }
      else state.value = element.value;
      if (element === active) {
        try { state.selectionStart = element.selectionStart; state.selectionEnd = element.selectionEnd; } catch (e) {}
      }
      controls.push(state);
    });
    root.querySelectorAll('details,[aria-expanded],[aria-selected],[aria-pressed]').forEach(function (element) {
      var key = _uiElementKey(root, element);
      if (!key) return;
      var attrs = {};
      ['aria-expanded','aria-selected','aria-pressed'].forEach(function (name) {
        if (element.hasAttribute(name)) attrs[name] = element.getAttribute(name);
      });
      toggles.push({ key: key, open: element.tagName === 'DETAILS' ? element.open : undefined, attrs: attrs });
    });
    var scrollers = [];
    [root].concat(Array.from(root.querySelectorAll('*'))).forEach(function (element) {
      if (!element.scrollTop && !element.scrollLeft) return;
      var key = _uiElementKey(root, element);
      if (key) scrollers.push({ key: key, top: element.scrollTop, left: element.scrollLeft });
    });
    var focusKey = active && root.contains(active) ? _uiElementKey(root, active) : null;
    return { page: typeof App !== 'undefined' ? App.page : null, x: window.scrollX, y: window.scrollY, focusKey: focusKey, controls: controls, toggles: toggles, scrollers: scrollers };
  }

  function _restorePageUiState(state) {
    if (!state) return;
    var root = document.getElementById('mainArea');
    if (!root) return;
    state.controls.forEach(function (saved) {
      var element = _uiElementForKey(root, saved.key);
      if (!element) return;
      if (saved.html !== undefined) element.innerHTML = saved.html;
      else if (saved.values) {
        Array.from(element.options).forEach(function (option) { option.selected = saved.values.includes(option.value); });
      } else if (saved.type === 'checkbox' || saved.type === 'radio') {
        element.checked = saved.checked;
        element.value = saved.value;
      } else if (saved.value !== undefined) element.value = saved.value;
    });
    (state.toggles || []).forEach(function (saved) {
      var element = _uiElementForKey(root, saved.key);
      if (!element) return;
      if (saved.open !== undefined) element.open = saved.open;
      Object.keys(saved.attrs).forEach(function (name) { element.setAttribute(name, saved.attrs[name]); });
    });
    var focused = state.controls.find(function (saved) { return saved.focused; });
    var focusTarget = focused ? _uiElementForKey(root, focused.key) : _uiElementForKey(root, state.focusKey);
    if (focusTarget && typeof focusTarget.focus === 'function') {
      var element = focusTarget;
      try { element.focus({ preventScroll: true }); } catch (e) { element.focus(); }
      if (focused && focused.selectionStart !== undefined && typeof element.setSelectionRange === 'function') {
        try { element.setSelectionRange(focused.selectionStart, focused.selectionEnd); } catch (e) {}
      }
    }
    state.scrollers.forEach(function (saved) {
      var element = _uiElementForKey(root, saved.key);
      if (element) { element.scrollTop = saved.top; element.scrollLeft = saved.left; }
    });
    window.scrollTo(state.x, state.y);
  }

  function _pageHasActiveEdit() {
    var modal = document.getElementById('modalBackdrop');
    if (modal && modal.classList.contains('open')) return true;
    var active = document.activeElement;
    return !!(active && active.matches && active.matches('input,select,textarea,[contenteditable="true"]'));
  }

  function _runRemotePageRender() {
    _remoteRenderTimer = null;
    if (!_remoteRenderPending) return;
    if (KeepPlace.typing()) { // wait until the cell or box being edited is finished
      _remoteRenderTimer = setTimeout(_runRemotePageRender, 1500);
      return;
    }
    _remoteRenderPending = false;
    _lastRemoteRenderAt = Date.now();
    var state = _capturePageUiState();
    var place = KeepPlace.capture();
    var page = typeof App !== 'undefined' ? App.page : null;
    try {
      Promise.resolve(renderCurrentPage()).then(function () {
        if (typeof App !== 'undefined' && App.page !== page) return;
        _restorePageUiState(state);
        KeepPlace.restore(place);
      }).catch(function (e) { console.warn('[FB] Page refresh failed:', e.message); });
    } catch (e) { console.warn('[FB] Page refresh failed:', e.message); }
  }

  function _scheduleRemotePageRender() {
    if (typeof renderCurrentPage !== 'function') return;
    _remoteRenderPending = true;
    if (_remoteRenderTimer) return;
    var remaining = Math.max(0, _remoteRenderIntervalMs - (Date.now() - _lastRemoteRenderAt));
    _remoteRenderTimer = setTimeout(_runRemotePageRender, remaining);
  }
  window.FB.schedulePageRender = _scheduleRemotePageRender;

  function _maybeStartChangeListener() {
    if (typeof DB !== 'undefined' && DB.dataBridge) return;
    if (_listenerStarted) return;
    _listenerStarted = true;
    _lastRemoteRenderAt = Date.now();
    _startChangeListener();
  }
  function _stopChangeListener() {
    if (_unsubChangeListener) { try { _unsubChangeListener(); } catch (e) {} _unsubChangeListener = null; }
    _listenerStarted = false;
    if (_remoteRenderTimer) { clearTimeout(_remoteRenderTimer); _remoteRenderTimer = null; }
    _remoteRenderPending = false;
  }

  FB.stopSchoolDataSync = function () {
    if (_pushTimer) { clearTimeout(_pushTimer); _pushTimer = null; }
    _stopChangeListener();
  };

  function _startChangeListener() {
    let timer = null;
    const refresh = async () => {
      try {
        if (!DB.store) return;
        if (sync.dirty(DB.store, window.FB.uid) && !(await FB.push())) return;
        const before = JSON.stringify(DB.store);
        const remote = await sync.pull();
        if (!remote) return;
        // Something was edited while loading: save it first, then reload.
        if (JSON.stringify(DB.store) !== before) { await FB.push(); timer = setTimeout(refresh, 800); return; }
        if (JSON.stringify(remote) === before) return; // our own save echoing back: leave the screen alone
        _applyRemote(remote);
        _refreshCache();
        _syncOwnSessionFromRemote(remote);
        document.dispatchEvent(new CustomEvent('db-synced'));
        _scheduleRemotePageRender();
      } catch (e) { _showConnectionError('live update failed (' + e.message + ')'); }
    };
    const channel = supabase.channel('school-tables');
    Object.keys(TableSync.KEYS).forEach(table => channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => {
      clearTimeout(timer); timer = setTimeout(refresh, 800);
    }));
    channel.subscribe();
    _unsubChangeListener = () => { clearTimeout(timer); supabase.removeChannel(channel); };
  }

  // Keeps the CURRENTLY signed-in person's own session (role/status/name shown in the
  // sidebar, and which menu items/pages they're allowed) in step with changes an
  // Administrator makes elsewhere — e.g. approving a pending role request, changing a
  // role, or suspending an account — without requiring them to log out and back in.
  // Without this, App.session is only ever set once at login/boot and silently goes
  // stale the moment someone else edits that user's record.
  function _syncOwnSessionFromRemote(remote) {
    if (typeof App === 'undefined' || !App.session || !App.session.uid) return;
    var users = remote.users || {};
    var u = users[App.session.uid];
    if (!u) return;

    if (u.status === 'Suspended') {
      alert('Your account has been suspended by an Administrator. You will now be signed out.');
      if (typeof doLogout === 'function') doLogout();
      return;
    }

    var roleChanged = u.role !== App.session.role;
    var statusChanged = u.status !== App.session.status;
    var nameChanged = u.name !== App.session.name;
    var wasPending = App.session.status === 'Pending Approval';
    var stillPending = u.status === 'Pending Approval';
    App.session.role = u.role;
    App.session.status = u.status;
    App.session.name = u.name;

    if ((roleChanged || statusChanged || nameChanged) && typeof buildSidebar === 'function') { try { buildSidebar(); } catch (e) {} }

    if (roleChanged && wasPending && !stillPending) {
      alert('Your account has been approved as "' + u.role + '" by an Administrator.');
    } else if (roleChanged) {
      alert('An Administrator changed your role to "' + u.role + '".');
    }
  }

  function _buildPayload() {
    if (typeof DB === 'undefined' || !DB.store) return {};
    var p = JSON.parse(JSON.stringify(DB.store));
    delete p.session; // each device keeps its own local login session — never synced
    // Supabase documents cap out at 1MB — trim the largest ever-growing arrays so a
    // long-running school year doesn't eventually hit that ceiling.
    if (p.logs && p.logs.length > 300) p.logs = p.logs.slice(0, 300);
    if (p.notifications && p.notifications.length > 200) p.notifications = p.notifications.slice(0, 200);
    return p;
  }

  function _applyRemote(remote) {
    if (typeof DB === 'undefined') return;
    if (DB.dataBridge) return;
    var savedSession = (DB.store && DB.store.session) || null;
    DB.store = Object.assign({}, remote, { session: savedSession });
  }

  /* ---------------------------------------------------------------
     LIVE PRESENCE — Realtime Database, standard onDisconnect() pattern.
  --------------------------------------------------------------- */
  FB.presenceOnline = async function (uid, name, role, page) {
    if (!window.FB.rtdb) return;
    try {
      var presRef = window.FB.rtdb.ref('presence/' + uid);
      var loginAt = Date.now();
      var data = { uid: uid, name: name, role: role, page: page || 'Dashboard', loginTime: loginAt, lastActivity: loginAt, device: parseDevice(navigator.userAgent), online: true };
      await presRef.set(data);
      await presRef.onDisconnect().update({ online: false, lastActivity: firebase.database.ServerValue.TIMESTAMP });
      ['mousemove', 'keydown', 'click', 'touchstart'].forEach(function (ev) {
        document.addEventListener(ev, function () { _lastActivity = Date.now(); }, { passive: true });
      });
      clearInterval(_heartbeat);
      var doHeartbeat = async function () {
        try { await window.FB.rtdb.ref('presence/' + uid).update({ lastActivity: firebase.database.ServerValue.TIMESTAMP }); } catch (e) {}
      };
      setTimeout(function () { doHeartbeat(); _heartbeat = setInterval(doHeartbeat, 30000); }, 3000);
    } catch (e) { console.warn('[FB] Presence online failed:', e.message); }
  };

  FB.touchPage = function (uid, page) {
    if (!window.FB.rtdb || !uid) return;
    try { window.FB.rtdb.ref('presence/' + uid).update({ page: page, lastActivity: firebase.database.ServerValue.TIMESTAMP }); } catch (e) {}
  };

  FB.presenceOffline = async function (uid) {
    clearInterval(_heartbeat); _heartbeat = null;
    if (!window.FB.rtdb || !uid) return;
    try { await window.FB.rtdb.ref('presence/' + uid).set({ uid: uid, online: false, lastActivity: firebase.database.ServerValue.TIMESTAMP }); } catch (e) {}
  };

  FB.listenPresence = function (onUpdate) {
    if (!window.FB.rtdb) return null;
    try {
      window.FB.rtdb.ref('presence').on('value', function (snap) { if (onUpdate) onUpdate(snap.val() || {}); });
      return true;
    } catch (e) { console.warn('[FB] listenPresence:', e.message); return null; }
  };

  FB.init();
})();

function parseDevice(ua) {
  ua = ua || '';
  var browser = 'Unknown browser';
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/Chrome\//.test(ua)) browser = 'Chrome';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Safari\//.test(ua) && !/Chrome/.test(ua)) browser = 'Safari';
  var os = 'Unknown OS';
  if (/Windows/.test(ua)) os = 'Windows';
  else if (/Mac OS/.test(ua)) os = 'macOS';
  else if (/Android/.test(ua)) os = 'Android';
  else if (/iPhone|iPad/.test(ua)) os = 'iOS';
  else if (/Linux/.test(ua)) os = 'Linux';
  return browser + ' on ' + os;
}

/* ---------------------------------------------------------------
   Thin adapter so every existing module keeps calling
   FirebasePresence.init/touch/teardown exactly as before.
--------------------------------------------------------------- */
window.FirebasePresence = {
  connected: false,
  snapshot: {},
  async init(profile) {
    await FB.readyPromise();
    if (!window.FB.uid) return;
    const pageLabel = (typeof PAGE_TITLE !== 'undefined' && typeof App !== 'undefined' && PAGE_TITLE[App.page]) || 'Dashboard';
    await FB.presenceOnline(window.FB.uid, profile.name, profile.role, pageLabel);
    FB.listenPresence((data) => {
      this.snapshot = data;
      this.connected = true;
      if (typeof App !== 'undefined' && (App.page === 'liveserver' || App.page === 'rep_users' || App.page === 'dashboard') && typeof renderCurrentPage === 'function') {
        if (typeof FB.schedulePageRender === 'function') FB.schedulePageRender();
      }
    });
  },
  touch(page) {
    if (window.FB && FB.uid) FB.touchPage(FB.uid, (typeof PAGE_TITLE !== 'undefined' && PAGE_TITLE[page]) || page);
  },
  async teardown() {
    if (window.FB && FB.uid) await FB.presenceOffline(FB.uid);
  }
};
