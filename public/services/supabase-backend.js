/* Supabase implementation of the document, presence and function calls the app uses.
   It keeps the call shapes (window.firebase) so the screens did not need rewriting. */
(function () {
  const pending = {};
  let channelNo = 0;
  const check = r => { if (r.error) { const e = new Error(r.error.message); e.code = r.error.code === '42501' ? 'permission-denied' : r.error.code; throw e; } return r.data; };
  const newId = () => crypto.randomUUID().replace(/-/g, '');
  const table = () => supabase.from('docs');
  const snapDoc = (id, data) => ({ id, exists: data != null, data: () => data, metadata: { hasPendingWrites: false } });

  function listen(filter, load, next, fail) {
    let live = true, seq = 0;
    const run = async () => {
      const n = ++seq;
      try { const s = await load(); if (live && n === seq) next(s); }
      catch (e) { if (live && fail) fail(e); }
    };
    const ch = supabase.channel('docs-' + (++channelNo))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter }, run)
      .subscribe(status => { if (status === 'SUBSCRIBED') run(); });
    run();
    return () => { live = false; supabase.removeChannel(ch); };
  }

  function docRef(c, id) {
    const key = c + '/' + id;
    async function write(job) {
      pending[key] = (pending[key] || 0) + 1;
      try { check(await job()); } finally { pending[key]--; }
    }
    const ref = {
      id,
      async get() {
        if (c === 'username_index' || c === 'nrc_index') return snapDoc(id, check(await supabase.rpc('lookup_index', { c, k: id })));
        const row = check(await table().select('data').eq('collection', c).eq('id', id).maybeSingle());
        // Signed-out reads return no rows; never mistake that for an empty school.
        if (!row && c === 'school_store' && !(await supabase.auth.getSession()).data.session) throw new Error('Sign in required.');
        return snapDoc(id, row && row.data);
      },
      set: data => write(() => table().upsert({ collection: c, id, data: JSON.parse(JSON.stringify(data)), updated_at: new Date().toISOString() })),
      async update(field, value) {
        const entries = field && field.path ? [[field.path, value]] : Object.entries(field).map(([k, v]) => [[k], v]);
        for (const [path, val] of entries) await write(() => supabase.rpc('patch_doc', { c, k: id, path, val }));
      },
      collection: name => query(key + '/' + name),
      onSnapshot(a, b, d) {
        const next = typeof a === 'function' ? a : b, fail = typeof a === 'function' ? b : d;
        return listen('collection=eq.' + c, async () => {
          const s = await ref.get(); s.metadata.hasPendingWrites = !!pending[key]; return s;
        }, next, fail);
      }
    };
    return ref;
  }

  function query(c, opts = {}) {
    async function get() {
      let q = table().select('id,data').eq('collection', c);
      for (const [f, op, v] of opts.where || []) q = op === 'array-contains' ? q.contains('data', { [f]: [v] }) : q.eq('data->>' + f, v);
      if (opts.order) q = q.order('data->' + opts.order, { ascending: !opts.last });
      if (opts.last) q = q.limit(opts.last);
      const rows = check(await q);
      if (opts.last) rows.reverse();
      return { docs: rows.map(r => snapDoc(r.id, r.data)) };
    }
    return {
      doc: id => docRef(c, id || newId()),
      async add(data) { const id = newId(); check(await table().insert({ collection: c, id, data })); return docRef(c, id); },
      where: (f, op, v) => query(c, { ...opts, where: [...(opts.where || []), [f, op, v]] }),
      orderBy: f => query(c, { ...opts, order: f }),
      limitToLast: n => query(c, { ...opts, last: n }),
      get,
      onSnapshot: (next, fail) => listen('collection=eq.' + c, get, next, fail)
    };
  }

  const db = {
    collection: c => query(c),
    batch() {
      const jobs = [];
      return { set: (r, d) => jobs.push(() => r.set(d)), update: (r, d) => jobs.push(() => r.update(d)),
        async commit() { for (const job of jobs) await job(); } };
    }
  };

  // Presence: stale heartbeats count as offline (replaces onDisconnect).
  const TIMESTAMP = { now: true };
  const stamp = v => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === TIMESTAMP ? Date.now() : x]));
  const mine = {};
  const rtdb = {
    ref(path) {
      if (path === '.info/connected') return { on(_, cb) {
        const fire = () => cb({ val: () => navigator.onLine });
        addEventListener('online', fire); addEventListener('offline', fire); fire();
      } };
      const id = path.split('/')[1];
      const save = async v => { mine[id] = v; await docRef('presence', id).set(v); };
      return {
        set: v => save(stamp(v)),
        update: v => save({ ...mine[id], uid: id, ...stamp(v) }),
        onDisconnect: () => ({ async update() {
          addEventListener('pagehide', () => { if (mine[id] && mine[id].online) save({ ...mine[id], online: false }).catch(() => {}); });
        } }),
        on(_, cb) {
          let rows = [];
          const emit = () => cb({ val: () => Object.fromEntries(rows.map(d => {
            const p = d.data(); return [d.id, { ...p, online: p.online && Date.now() - p.lastActivity < 100000 }];
          })) });
          listen('collection=eq.presence', query('presence').get, s => { rows = s.docs; emit(); }, e => console.warn('[presence]', e.message));
          setInterval(emit, 30000);
        }
      };
    }
  };

  // These two calls are served by this app's own API routes; others still go to Edge Functions.
  const routes = { runtimeCapabilities: '/api/capabilities', adminResetPassword: '/api/admin/reset-password' };
  async function callRoute(path, body) {
    const session = (await supabase.auth.getSession()).data.session;
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (session ? session.access_token : '') },
      body: JSON.stringify(body || {})
    });
    if (!response.ok) throw new Error('Server returned HTTP ' + response.status + '.');
    return response.json();
  }
  const functions = { httpsCallable: name => async body => {
    if (routes[name]) return { data: await callRoute(routes[name], body) };
    const { data, error } = await supabase.functions.invoke(name, { body });
    if (error) throw new Error(error.message);
    return { data };
  } };

  const firestore = () => db;
  firestore.FieldPath = function (...path) { this.path = path; };
  const database = () => rtdb;
  database.ServerValue = { TIMESTAMP };
  window.firebase = { firestore, database, functions: () => functions };
})();
