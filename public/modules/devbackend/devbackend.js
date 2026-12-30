async function renderDevBackend(){
  const main = document.getElementById('mainArea');
  if(!App.session || App.session.role !== 'Developer'){
    main.innerHTML = `<div class="page-head"><div><h1>Developer Backend</h1></div></div><div class="empty-note">This area is restricted to the Developer role.</div>`;
    return;
  }
  SETTINGS.featureToggles = SETTINGS.featureToggles || { bulkEdit:true, attendance:true, masterAnalysis:true, performanceTrends:true, notifications:true };
  SETTINGS.labels = SETTINGS.labels || {};
  const schoolIntelligencePlan = SchoolIntelligenceAnalytics.normalizeConfig(SETTINGS.intel).selectedPlan;
  main.innerHTML = `
    <div class="page-head"><div><h1>Developer Backend</h1><div class="meta">Full system configuration &mdash; visible only to the Developer role in this menu</div></div></div>
    <div class="empty-note">&#9888;&nbsp; This panel is UI-gated only, not secured by a real authentication server. Anyone who edits this page's source could reach it. Treat it as a convenience view, not a vault.</div>

    <div class="panel">
      <h2>Maintenance mode</h2>
      <div class="panel-sub">While on, every role except Developer and Super Administrator is locked out of all modules (they'll only see Logout).</div>
      <label style="font-size:13px;display:flex;align-items:center;gap:8px;"><input type="checkbox" id="maintToggle" ${App.maintenanceMode?'checked':''}> Maintenance mode is ${App.maintenanceMode?'ON':'OFF'}</label>
    </div>

    <div class="panel">
      <h2>Feature toggles</h2>
      <div class="panel-sub">Turn optional modules on or off school-wide.</div>
      ${Object.keys(SETTINGS.featureToggles).map(k=>`<label style="font-size:13px;display:flex;align-items:center;gap:8px;margin-bottom:6px;">
        <input type="checkbox" data-toggle="${k}" ${SETTINGS.featureToggles[k]?'checked':''}> ${k.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase())}
      </label>`).join('')}
      <div class="modal-actions"><button class="btn sm" id="saveTogglesBtn">Save toggles</button></div>
    </div>

    <div class="panel">
      <h2>School Intelligence plan</h2>
      <div class="panel-sub">Select the plan setting used by School Intelligence. This is a manual setting and does not verify or change the Supabase subscription.</div>
      <div class="field-grid"><div class="field"><label>Selected plan</label><select id="devSiPlan"><option value="spark" ${schoolIntelligencePlan==='spark'?'selected':''}>Spark</option><option value="blaze" ${schoolIntelligencePlan==='blaze'?'selected':''}>Blaze</option></select></div></div>
      <div class="modal-actions"><button class="btn sm" id="saveDevSiPlan">Save plan</button></div>
    </div>

    <div class="panel">
      <h2>System text &amp; terminology</h2>
      <div class="panel-sub">Override any sidebar label without touching code. Leave blank to use the default.</div>
      ${ALL_NAV_KEYS.filter(k=>k!=='logout').map(k=>`<div class="field" style="display:inline-block;width:calc(33% - 8px);margin:0 8px 10px 0;">
        <label>${PAGE_TITLE[k]||k}</label><input type="text" data-label="${k}" placeholder="${PAGE_TITLE[k]||k}" value="${escAttr(SETTINGS.labels[k]||'')}" style="width:100%;padding:6px 8px;border:1px solid var(--line);border-radius:6px;">
      </div>`).join('')}
      <div class="modal-actions"><button class="btn sm" id="saveLabelsBtn">Save labels</button></div>
    </div>

    <div class="panel">
      <h2>Footer branding</h2>
      <div class="panel-sub">Shown at the bottom of every page and clickable to reopen this panel.</div>
      <div style="display:flex;gap:8px;"><input id="devFooter" value="${escAttr(SETTINGS.footerCredit)}" style="flex:1;padding:8px 10px;border:1px solid var(--line);border-radius:8px;"><button class="btn sm" id="devFooterSave">Save</button></div>
    </div>

    <div class="panel">
      <h2>API configuration</h2>
      <div class="panel-sub">No external API is wired up in this prototype &mdash; this is a placeholder for when one is. Values are stored but not yet used anywhere.</div>
      <div class="field-grid">
        <div class="field"><label>API base URL</label><input id="apiBase" value="${escAttr(SETTINGS.apiBase||'')}" placeholder="https://api.example.com"></div>
        <div class="field"><label>API key</label><input id="apiKey" value="${escAttr(SETTINGS.apiKey||'')}" placeholder="(not sent anywhere yet)"></div>
      </div>
      <div class="modal-actions"><button class="btn sm" id="saveApiBtn">Save</button></div>
    </div>

    <div class="panel">
      <h2>Supabase connection</h2>
      <div class="panel-sub">Check the remote ecole-ms project connection. This check does not read school records.</div>
      <button class="btn sm" id="checkSupabaseBtn">Check connection</button>
      <p id="supabaseCheckResult" role="status">Not checked</p>
    </div>

    <div class="panel">
      <h2>System diagnostics</h2>
      <div class="table-wrap"><table><tbody>
        <tr><td class="name-cell">Terms recorded</td><td class="num">${App.terms.length}</td></tr>
        <tr><td class="name-cell">Classes configured</td><td class="num">${ALL_CLASS_ORDER.length} (${(SETTINGS.customClasses||[]).length} custom)</td></tr>
        <tr><td class="name-cell">Roles defined</td><td class="num">${Object.keys(SETTINGS.roleMenu||{}).length}</td></tr>
        <tr><td class="name-cell">Log entries</td><td class="num" id="diagLogCount">&hellip;</td></tr>
        <tr><td class="name-cell">Storage layer</td><td class="num">Supabase (school_store/main) &mdash; synced in real time across every device, with a local cache fallback</td></tr>
        <tr><td class="name-cell">Version</td><td class="num">Prototype 2.0</td></tr>
      </tbody></table></div>
    </div>

    <div class="panel">
      <h2>Maintenance</h2>
      <div class="panel-sub">Destructive actions &mdash; use with care.</div>
      <button class="btn line sm" id="resetAllBtn" style="color:var(--bad);">Erase all data</button>
    </div>
  `;
  DB.get('logs', []).then(logs=>{ const el = document.getElementById('diagLogCount'); if(el) el.textContent = logs.length; });
  document.getElementById('checkSupabaseBtn').onclick = async ()=>{
    const button = document.getElementById('checkSupabaseBtn');
    const result = document.getElementById('supabaseCheckResult');
    button.disabled = true;
    result.textContent = 'Checking...';
    try{
      await checkEcoleSupabaseConnection();
      result.textContent = 'Connected to ecole-ms. School data integration is still pending.';
    }catch(error){
      result.textContent = 'Connection check unavailable. ' + error.message;
    }finally{
      button.disabled = false;
    }
  };

  optionalChangeTarget('maintToggle').onchange = async (e)=>{
    App.maintenanceMode = e.target.checked;
    await logAction(`Maintenance mode turned ${App.maintenanceMode?'ON':'OFF'}`);
    buildSidebar();
  };
  document.getElementById('saveTogglesBtn').onclick = async ()=>{
    document.querySelectorAll('[data-toggle]').forEach(cb=> SETTINGS.featureToggles[cb.dataset.toggle] = cb.checked);
    await DB.set('settings', SETTINGS); await logAction('Updated feature toggles');
    alert('Saved.');
  };
  document.getElementById('saveDevSiPlan').onclick = async ()=>{
    SETTINGS.intel = Object.assign({}, SETTINGS.intel || {}, {selectedPlan:document.getElementById('devSiPlan').value});
    await DB.set('settings', SETTINGS);
    await logAction('Updated School Intelligence plan selection');
    alert('School Intelligence plan saved.');
  };
  document.getElementById('saveLabelsBtn').onclick = async ()=>{
    document.querySelectorAll('[data-label]').forEach(inp=>{ if(inp.value.trim()) SETTINGS.labels[inp.dataset.label]=inp.value.trim(); else delete SETTINGS.labels[inp.dataset.label]; });
    await DB.set('settings', SETTINGS); await logAction('Updated system terminology');
    buildSidebar();
    alert('Saved.');
  };
  document.getElementById('devFooterSave').onclick = async ()=>{ SETTINGS.footerCredit = document.getElementById('devFooter').value; await DB.set('settings', SETTINGS); applyTheme(); alert('Saved.'); };
  document.getElementById('saveApiBtn').onclick = async ()=>{
    SETTINGS.apiBase = document.getElementById('apiBase').value; SETTINGS.apiKey = document.getElementById('apiKey').value;
    await DB.set('settings', SETTINGS); alert('Saved (not yet connected to any live API).');
  };
  document.getElementById('resetAllBtn').onclick = async ()=>{
    if(!confirm('This erases every term, pupil and setting stored in this browser. This cannot be undone. Continue?')) return;
    if(!confirm('Really sure? Consider downloading a Backup first.')) return;
    for(const t of App.terms) for(const ck of ALL_CLASS_ORDER) await DB.set(`students:${t.id}:${ck}`, []);
    await DB.set('db:meta', null); await DB.set('settings', null); await DB.set('logs', []);
    location.reload();
  };
}
