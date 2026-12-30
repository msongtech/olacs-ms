/* =====================================================================================
   DB.JS — École Songwe School Management System
   The whole app's data lives in one in-memory object (DB.store), pulled from a single
   Supabase document at boot, kept live via a real-time listener (services/firebase.js),
   and pushed back on a short debounce whenever something changes.

   By design there is NO local/offline fallback here — no localStorage cache, nothing
   saved to disk. Every read and write goes straight to Supabase. If Supabase can't be
   reached, DB.get/DB.set surface that clearly (see services/firebase.js's connection
   error banner) instead of silently working from stale local data.

   Every module still calls the same DB.get(key, fallback) / DB.set(key, value) it
   always has — only what happens underneath changed.
===================================================================================== */
const DB = { store: null, dataBridge: null };

// Called by a future application bootstrap after its data transport is ready.
// A failed load leaves the current database unchanged.
DB.installDataBridge = async function (bridge) {
  if (!bridge || typeof bridge.ready !== 'function' || typeof bridge.set !== 'function') {
    throw new Error('A school data bridge is required.');
  }
  if (DB.store || DB.dataBridge) {
    throw new Error('Install the data bridge before loading school data.');
  }
  await bridge.ready();
  if (!bridge.store) throw new Error('School data bridge did not load.');
  if (DB.store || DB.dataBridge) {
    throw new Error('School data was loaded while the bridge was starting.');
  }
  if (typeof FB !== 'undefined' && FB.stopSchoolDataSync) FB.stopSchoolDataSync();
  DB.dataBridge = bridge;
  DB.store = bridge.store;
};

DB.connectSupabase = async function (createClient) {
  const transport = createEcoleSupabaseDataStore(createClient, createSchoolDataStore);
  const bridge = createSchoolDataBridge(transport);
  await DB.installDataBridge(bridge);
};

async function _dbEnsureReady() {
  if (DB.dataBridge) {
    await DB.dataBridge.ready();
    return;
  }
  if (DB.store) return;
  await FB.readyPromise();
  const pulled = await FB.pull(); // populates DB.store via firebase.js's _applyRemote if found
  if (!DB.store) {
    if (!pulled && FB.pullFailed) return; // never seed over data that could not be read

    if (!pulled && FB.isOnline === false) {
      // Supabase is genuinely unreachable — services/firebase.js already shows a
      // visible connection-error banner. Start with an empty in-memory store so the
      // UI doesn't crash, but nothing here is persisted anywhere.
      DB.store = {};
    } else {
      // Reachable, but no school_store/main document exists yet: a genuinely fresh
      // deployment. Initialize real system configuration only; do not create dummy
      // pupils, teachers, exams, scores, or production records.
      DB.store = emptySeed();
      FB.push();
      console.log('[DB] Initialized empty school_store collection.');
    }
  }
}

DB.get = async function (key, fallback) {
  if (DB.dataBridge) return DB.dataBridge.get(key, fallback);
  await _dbEnsureReady();
  const v = DB.store ? DB.store[key] : undefined;
  return v !== undefined ? v : fallback;
};

DB.set = async function (key, value) {
  if (DB.dataBridge) {
    _showSaving(true);
    try { await DB.dataBridge.set(key, value); }
    finally { _showSaving(false); }
    return;
  }
  await _dbEnsureReady();
  if (!DB.store) throw new Error('School data is not loaded, so nothing was saved.');
  DB.store[key] = value;
  _showSaving(true);
  FB.scheduleSync();
  setTimeout(() => _showSaving(false), 400);
};

function _showSaving(on) {
  const p = document.getElementById('savingPill');
  if (!p) return;
  if (on) p.classList.add('show'); else setTimeout(() => p.classList.remove('show'), 350);
}

async function logAction(msg) {
  const logs = await DB.get('logs', []);
  logs.unshift({ ts: new Date().toISOString(), msg, user: (App.session && App.session.name) || 'Guest', role: (App.session && App.session.role) || '—' });
  if (logs.length > 300) logs.length = 300;
  await DB.set('logs', logs);
}

/* Starter store written once, only on a completely fresh deployment. It creates
   configuration and one empty term only; production data must be entered through the
   correct modules. */
function emptySeed() {
  const termId = 'term_demo_' + Date.now();
  const now = Date.now();
  const settings = defaultSettings();
  return {
    settings,
    ['db:meta']: { terms: [{ id: termId, name: 'Term 1 - ' + (settings.academicYear || '2026'), academicYearId:'ay_' + (settings.academicYear || '2026'), academicYear:settings.academicYear || '2026', createdAt: now, archived:false }], currentTermId: termId },
    teachers: [],
    users: {},
    logs: [{ ts: new Date(now).toISOString(), msg: 'Empty system initialized on first deployment', user: 'System', role: 'System' }],
    guardians: {},
    subjectAllocations: {},
    classTeachers: {},
    overallClassTeachers: {},
    sectionTeachers: {},
    classSubjects: null,
    examinations: [],
    savedTimetables: [],
    invigilation: { main: {}, nursery: {} },
    notifications: [],
    session: null
  };
}
