/* Compatibility bridge for modules using DB.get/DB.set and DB.store.
   Supply a data transport and await ready() before using the bridge. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.createSchoolDataBridge = factory().createSchoolDataBridge;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function createSchoolDataBridge(transport) {
    if (!transport || typeof transport.snapshot !== 'function' ||
        typeof transport.set !== 'function') {
      throw new Error('A school data transport is required.');
    }
    let store = null;
    let loading = null;
    const writes = new Set();
    const copy = value => JSON.parse(JSON.stringify(value));

    function ready() {
      if (store) return Promise.resolve();
      if (!loading) {
        loading = transport.snapshot().then(data => {
          if (!data || !data['db:meta'] || !data.settings) {
            throw new Error('School data is not ready for application use.');
          }
          store = Object.assign(Object.create(null), data, { session: null });
        }).finally(() => { loading = null; });
      }
      return loading;
    }

    async function get(key, fallback) {
      await ready();
      return store[key] === undefined ? fallback : store[key];
    }

    async function set(key, value) {
      await ready();
      if (value === undefined) throw new Error('School data must be JSON.');
      if (key === 'session') {
        store.session = value;
        return;
      }
      const snapshot = copy(value);
      const write = transport.set(key, snapshot).then(() => {
        store[key] = snapshot;
      }).catch(async error => {
        // Some legacy screens edit objects returned by get() in place.
        // Reload the saved value after a failed write when possible.
        if (typeof transport.get === 'function') {
          try {
            const saved = await transport.get(key, undefined);
            if (saved === undefined) delete store[key];
            else store[key] = saved;
          } catch (_) { /* Preserve the original write error. */ }
        }
        throw error;
      });
      writes.add(write);
      try { await write; }
      finally { writes.delete(write); }
    }

    async function flush() {
      await ready();
      await Promise.all(Array.from(writes));
    }

    return { ready, get, set, flush, get store() { return store; } };
  }

  return { createSchoolDataBridge };
});
