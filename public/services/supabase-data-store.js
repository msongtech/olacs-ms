/* Data transport for the planned Supabase integration.
   The caller supplies a configured Supabase client. This module does not
   initialize a client or change the running application's database. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.createSchoolDataStore = factory().createSchoolDataStore;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function createSchoolDataStore(client) {
    if (!client || typeof client.schema !== 'function') {
      throw new Error('A Supabase client is required.');
    }
    const table = client.schema('ecole_app').from('entries');
    const revisions = new Map();
    const pending = new Map();
    const copy = value => JSON.parse(JSON.stringify(value));
    const checkKey = key => {
      if (typeof key !== 'string' || !key || key === 'session') {
        throw new Error('Invalid school data key.');
      }
    };

    async function read(key) {
      const { data, error } = await table
        .select('entry_value,revision').eq('entry_key', key).maybeSingle();
      if (error) throw new Error('Could not read school data: ' + error.message);
      revisions.set(key, data ? Number(data.revision) : null);
      return data;
    }

    async function get(key, fallback) {
      checkKey(key);
      if (pending.has(key)) await pending.get(key);
      const row = await read(key);
      return row ? copy(row.entry_value) : fallback;
    }

    async function snapshot() {
      await Promise.all(Array.from(pending.values()));
      const values = Object.create(null);
      const nextRevisions = new Map();
      const pageSize = 250;
      for (let start = 0; ; start += pageSize) {
        const { data, error } = await table.select('entry_key,entry_value,revision')
          .order('entry_key').range(start, start + pageSize - 1);
        if (error) throw new Error('Could not load school data: ' + error.message);
        if (!Array.isArray(data)) throw new Error('Unexpected school data response.');
        for (const row of data) {
          checkKey(row.entry_key);
          const revision = Number(row.revision);
          if (!Number.isSafeInteger(revision) || revision < 1) {
            throw new Error('Invalid school data revision.');
          }
          values[row.entry_key] = copy(row.entry_value);
          nextRevisions.set(row.entry_key, revision);
        }
        if (data.length < pageSize) break;
      }
      revisions.clear();
      for (const [key, revision] of nextRevisions) revisions.set(key, revision);
      return values;
    }

    function set(key, value) {
      checkKey(key);
      if (value === undefined) throw new Error('School data must be JSON.');
      const snapshot = copy(value);
      const previous = pending.get(key) || Promise.resolve();
      const write = previous.catch(() => {}).then(async () => {
        if (!revisions.has(key)) await read(key);
        const revision = revisions.get(key);
        let result;
        if (revision === null) {
          result = await table.insert({
            entry_key: key, entry_value: snapshot, revision: 1
          }).select('revision').single();
        } else {
          result = await table.update({
            entry_value: snapshot, revision: revision + 1
          }).eq('entry_key', key).eq('revision', revision)
            .select('revision').maybeSingle();
        }
        if (result.error || !result.data) {
          revisions.delete(key);
          throw new Error(result.error
            ? 'Could not save school data: ' + result.error.message
            : 'School data changed elsewhere. Reload before saving.');
        }
        revisions.set(key, Number(result.data.revision));
      });
      pending.set(key, write);
      return write.finally(() => {
        if (pending.get(key) === write) pending.delete(key);
      });
    }

    return { get, set, snapshot };
  }

  return { createSchoolDataStore };
});
