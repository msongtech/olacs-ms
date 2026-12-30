/* Turns the app's in-memory store into real table rows and back, and saves only changed rows. */
(function (root) {
  const KEYS = { students: ['term_id','class_key','row_key'], scores: ['term_id','class_key','row_key','subject','assessment'],
    attendance: ['term_id','class_key','day','row_key'], teachers: ['row_key'], app_users: ['uid'], activity_log: ['row_key'], app_settings: ['key'] };
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  // Move text fields into their own columns; anything else stays in data.
  const split = (obj, map) => { const data = { ...obj }, cols = {};
    for (const [col, f] of Object.entries(map)) { cols[col] = typeof data[f] === 'string' ? data[f] : null; if (cols[col] !== null) delete data[f]; }
    return { ...cols, data }; };
  const join = (row, map) => { const o = { ...row.data }; for (const [col, f] of Object.entries(map)) if (row[col] != null) o[f] = row[col]; return o; };
  const PUPIL = { adm_no: 'admNo', name: 'name', gender: 'gender', section: 'section' };
  const TEACHER = { name: 'name', user_uid: 'userUid' };
  const USER = { name: 'name', username: 'username', email: 'email', role: 'role', status: 'status' };
  const unique = (seen, k) => { while (seen.has(k)) k += '~'; seen.add(k); return k; };
  const isRegister = v => isObj(v) && Object.values(v).every(d => isObj(d) && Object.entries(d).every(([i, s]) => /^\d+$/.test(i) && typeof s === 'string'));

  function toRows(store) {
    const out = {}; for (const t in KEYS) out[t] = new Map();
    const put = (t, row) => out[t].set(JSON.stringify(KEYS[t].map(k => row[k])), row);
    const ids = {}; // class list order, used to turn attendance positions into pupil IDs
    for (const [key, list] of Object.entries(store)) if (key.startsWith('students:') && Array.isArray(list) && list.every(isObj)) {
      list.forEach(p => { p.id ||= crypto.randomUUID().replace(/-/g, ''); });
      ids[key.slice(9)] = list.map(p => String(p.id));
    }
    for (const [key, raw] of Object.entries(store)) {
      if (key === 'session' || raw === undefined) continue;
      const value = JSON.parse(JSON.stringify(raw));
      const [kind, term_id, class_key, extra] = key.split(':');
      const perClass = class_key !== undefined && extra === undefined;
      if (kind === 'students' && perClass && Array.isArray(value) && value.every(isObj)) {
        const seen = new Set();
        value.forEach((s, ord) => {
          const row_key = unique(seen, String(s.id || 'row-' + ord));
          if (isObj(s.scores)) for (const [subject, slots] of Object.entries(s.scores)) {
            if (!isObj(slots) || !Object.keys(slots).length) continue;
            for (const [assessment, v] of Object.entries(slots)) put('scores', { term_id, class_key, row_key, subject, assessment,
              score: typeof v === 'number' ? v : null, other: typeof v === 'number' ? null : v });
            delete s.scores[subject];
          }
          put('students', { term_id, class_key, row_key, ord, ...split(s, PUPIL) });
        });
      } else if (kind === 'attendance' && perClass && isRegister(value)) {
        const notes = store[`attendanceNotes:${term_id}:${class_key}`] || {};
        for (const [day, marks] of Object.entries(value)) {
          const list = Object.entries(marks).map(([i, status]) => [(ids[term_id + ':' + class_key] || [])[i], status, (notes[day] || {})[i] ?? null]).filter(m => m[0]);
          for (const [row_key, status, note] of list.length ? list : [['', '', null]]) put('attendance', { term_id, class_key, day, row_key, status, note });
        }
      } else if (kind === 'attendanceNotes' && perClass) {
        continue; // stored on the attendance rows
      } else if (key === 'teachers' && Array.isArray(value) && value.every(isObj)) {
        const seen = new Set();
        value.forEach((t, ord) => put('teachers', { row_key: unique(seen, String(t.id || 'row-' + ord)), ord, ...split(t, TEACHER) }));
      } else if (key === 'users' && isObj(value)) {
        for (const [uid, u] of Object.entries(value)) put('app_users', { uid, ...split(u, USER) });
      } else if (key === 'logs' && Array.isArray(value)) {
        const seen = new Set();
        [...value].reverse().forEach(l => { const s = split(l, { ts: 'ts', actor: 'user', msg: 'msg' });
          put('activity_log', { row_key: unique(seen, [l.ts, l.user, l.msg].join('|')), ...s }); });
      } else put('app_settings', { key, value });
    }
    return out;
  }

  function toStore(rows) {
    const store = { teachers: [], users: {}, logs: [] };
    for (const r of rows.app_settings) store[r.key] = r.value;
    const pupils = {};
    for (const r of [...rows.students].sort((a, b) => a.ord - b.ord)) {
      const s = join(r, PUPIL);
      (store[`students:${r.term_id}:${r.class_key}`] ||= []).push(s);
      pupils[JSON.stringify([r.term_id, r.class_key, r.row_key])] = s;
    }
    for (const r of rows.scores) {
      const s = pupils[JSON.stringify([r.term_id, r.class_key, r.row_key])];
      if (s) ((s.scores ||= {})[r.subject] ||= {})[r.assessment] = r.score != null ? Number(r.score) : r.other;
    }
    for (const r of rows.attendance) {
      const ck = `${r.term_id}:${r.class_key}`;
      const day = (((store['attendance:' + ck] ||= {}))[r.day] ||= {});
      const i = (store['students:' + ck] || []).findIndex(p => String(p.id) === r.row_key);
      if (i < 0) continue;
      day[i] = r.status;
      if (r.note != null) ((store['attendanceNotes:' + ck] ||= {})[r.day] ||= {})[i] = r.note;
    }
    store.teachers = [...rows.teachers].sort((a, b) => a.ord - b.ord).map(r => join(r, TEACHER));
    for (const r of rows.app_users) store.users[r.uid] = join(r, USER);
    store.logs = [...rows.activity_log].sort((a, b) => String(b.ts).localeCompare(String(a.ts))).slice(0, 300).map(r => join(r, { ts: 'ts', actor: 'user', msg: 'msg' }));
    return store;
  }

  const same = (a, b) => a === b || (!!a && !!b && typeof a === 'object' && typeof b === 'object' &&
    Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => same(a[k], b[k])));

  // When pupils are removed or reordered, move the in-memory registers with them.
  function reindex(store, base) {
    const before = {};
    for (const r of [...base.students.values()].sort((a, b) => a.ord - b.ord)) (before[r.term_id + ':' + r.class_key] ||= []).push(r.row_key);
    for (const [ck, old] of Object.entries(before)) {
      const now = (store['students:' + ck] || []).map(p => String(p.id));
      if (old.every((id, i) => now[i] === id)) continue;
      for (const key of ['attendance:' + ck, 'attendanceNotes:' + ck]) for (const [day, marks] of Object.entries(store[key] || {})) {
        const moved = {};
        for (const [i, v] of Object.entries(marks)) { const at = now.indexOf(old[i]); if (at >= 0) moved[at] = v; }
        store[key][day] = moved;
      }
    }
  }

  const ADMIN_KEYS = ['classTeachers', 'overallClassTeachers', 'sectionTeachers', 'subjectAllocations'];

  function createTableSync(io) {
    let base = null, queue = Promise.resolve();
    const serial = job => (queue = queue.catch(() => {}).then(job));
    function diff(now, me) {
      const ops = [];
      const mine = base.app_users.get(JSON.stringify([me]));
      const active = !!mine && mine.status === 'Active' && mine.role !== 'Guest';
      const admin = active && ['Developer','Super Administrator','Administrator'].includes(mine.role);
      for (const t in KEYS) {
        for (const [k, row] of now[t]) {
          // Only admins may create class assignments; others must not send the empty defaults.
          if (t === 'app_settings' && !admin && !base[t].has(k) && ADMIN_KEYS.includes(row.key)) continue;
          if (!same(base[t].get(k), row)) ops.push({ t, op: 'put', row });
        }
        // Logs are only removed by "Clear logs"; nobody deletes their own account row by saving.
        if (t === 'activity_log' && now[t].size) continue;
        for (const [k, row] of base[t]) if (!now[t].has(k) && !(t === 'app_users' && row.uid === me)) ops.push({ t, op: 'del', row });
      }
      // Guests waiting for approval may only save their own profile.
      if (!active && me) return ops.filter(o => o.t === 'app_users' && o.row.uid === me);
      // parents before children when adding, after them when deleting
      const order = o => (o.op === 'put' ? 0 : 10) + (o.t === 'students' ? 0 : 1);
      return ops.sort((a, b) => order(a) - order(b));
    }
    async function fetchStore() {
      const rows = {};
      await Promise.all(Object.keys(KEYS).map(async t => { rows[t] = await io.selectAll(t, KEYS[t]); }));
      const store = toStore(rows);
      base = toRows(store);
      return Object.values(rows).some(r => r.length) ? store : null;
    }
    return {
      pull: () => serial(fetchStore),
      push: (getStore, me) => serial(async () => {
        if (!base) throw new Error('School data has not been loaded.');
        const store = getStore();
        reindex(store, base);
        const now = toRows(store), ops = diff(now, me);
        if (ops.length) await io.save(ops);
        base = now;
        return ops.length;
      }),
      dirty: (store, me) => !!base && diff(toRows(store), me).length > 0
    };
  }
  const api = { createTableSync, toRows, toStore, KEYS };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.TableSync = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
