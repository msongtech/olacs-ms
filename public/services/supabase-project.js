/* Public project connection details for the planned integration.
   The SDK and data-store factory are supplied by the application at cutover. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else Object.assign(root, factory());
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const projectUrl = (globalThis.__SUPABASE_CONFIG__ || {}).url || 'https://kfmvsjugtuyhbidhbijm.supabase.co';
  const publishableKey = (globalThis.__SUPABASE_CONFIG__ || {}).publishableKey || 'sb_publishable_JvZ7rkpu6sGvzii3vKM1Lw_iAy756Dm';

  function createEcoleSupabaseDataStore(createClient, createSchoolDataStore) {
    if (typeof createClient !== 'function' || typeof createSchoolDataStore !== 'function') {
      throw new Error('The Supabase SDK and school data-store factory are required.');
    }
    return createSchoolDataStore(createClient(projectUrl, publishableKey));
  }

  async function checkEcoleSupabaseConnection(fetchRequest = globalThis.fetch) {
    const response = await fetchRequest(
      projectUrl + '/rest/v1/ecole_connection_status?select=project,version&limit=1',
      { headers: { apikey: publishableKey } }
    );
    if (!response.ok) {
      throw new Error('Connection check returned HTTP ' + response.status + '.');
    }
    const rows = await response.json();
    if (!Array.isArray(rows) || !rows.some(row => row.project === 'ecole-ms' && row.version === 1)) {
      throw new Error('The connection-check migration is not ready.');
    }
    return true;
  }

  return { projectUrl, publishableKey, createEcoleSupabaseDataStore, checkEcoleSupabaseConnection };
});
