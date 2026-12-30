/* Top-bar search: features and pupils, with a side panel of one pupil's records. Also score-box and section tools. */
(function () {
  const css = document.createElement('style');
  css.textContent = `
    input[type=number]{-moz-appearance:textfield;appearance:textfield;}
    input[type=number]::-webkit-inner-spin-button,input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0;}
    #mainArea table input[type=number]{min-width:4.6em;height:36px;font-size:16px;text-align:center;}
    #gsDrop{position:fixed;z-index:9000;background:var(--paper,#fff);border:1px solid var(--line,#ddd);border-radius:10px;box-shadow:0 12px 30px rgba(0,0,0,.18);max-height:60vh;overflow:auto;min-width:280px;}
    #gsDrop button{display:block;width:100%;text-align:left;border:0;background:none;padding:9px 12px;cursor:pointer;color:inherit;}
    #gsDrop button:hover{background:rgba(110,31,43,.08);}
    #gsPanel{position:fixed;z-index:8999;top:0;right:0;bottom:0;width:min(440px,100%);overflow:auto;background:var(--paper,#fff);box-shadow:-10px 0 30px rgba(0,0,0,.2);padding:16px;}
    #gsPanel table{width:100%;font-size:12.5px;text-align:left;} #gsPanel .tabs{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0;}`;
  document.head.appendChild(css);
  // Scrolling over a focused mark must not change it.
  document.addEventListener('wheel', () => { const el = document.activeElement; if (el && el.type === 'number') el.blur(); }, { passive: true });

  const FINANCE = ['Developer', 'Super Administrator', 'Administrator', 'Accountant', 'Bursar', 'Finance Officer'];
  const esc = v => escAttr(String(v ?? ''));
  const remove = id => { const el = document.getElementById(id); if (el) el.remove(); };
  async function pupils() {
    const out = [];
    for (const ck of await visibleClassKeysForSession()) for (const s of await loadClassData(App.currentTermId, ck)) out.push({ s, ck });
    return out;
  }
  const rowsTable = pairs => `<table>${pairs.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>` || '';
  const readable = o => Object.entries(o).filter(([, v]) => v !== '' && v !== null && typeof v !== 'object');
  const feeAccount = (s, ck) => (DB.store[`feeLedger:${App.currentTermId}:${ck}`] || {})[s.id];
  function records(s, match) {
    const found = [];
    for (const [key, value] of Object.entries(DB.store)) {
      if (!match.test(key) || !Array.isArray(value)) continue;
      for (const item of value) {
        const text = JSON.stringify(item);
        if ((s.id && text.includes(`"${s.id}"`)) || (s.admNo && text.includes(`"${s.admNo}"`))) found.push({ key: key.split(':')[0], item });
      }
    }
    return found.map(f => `<h4>${esc(f.key)}</h4>${rowsTable(readable(f.item))}`).join('') || '<div class="empty-note">No records for this pupil.</div>';
  }
  function openPanel({ s, ck }) {
    remove('gsDrop'); remove('gsPanel');
    const views = {
      Academic: () => `<table><tr><th>Subject</th><th>Mid</th><th>End</th></tr>${Object.entries(s.scores || {}).map(([su, v]) => `<tr><td>${esc(su)}</td><td>${esc(v.cat1)}</td><td>${esc(v.cat2)}</td></tr>`).join('')}</table>`,
      Enrollment: () => rowsTable(readable(s)),
      Attendance: () => { const n = {}; const list = DB.store[`students:${App.currentTermId}:${ck}`] || []; const i = list.findIndex(x => x.id === s.id);
        Object.values(DB.store[`attendance:${App.currentTermId}:${ck}`] || {}).forEach(day => { if (day[i]) n[day[i]] = (n[day[i]] || 0) + 1; });
        return Object.keys(n).length ? rowsTable(Object.entries(n)) : '<div class="empty-note">No attendance marked this term.</div>'; }
    };
    if (FINANCE.includes(App.session.role)) views.Finance = () => {
      const fee = feeAccount(s, ck);
      const paid = ((fee && fee.payments) || []).map(x => rowsTable(readable(x))).join('');
      return (paid ? '<h4>Fee payments</h4>' + paid : '') + (paid ? '' : records(s, /fee|finance|payment|invoice|receipt/i));
    };
    views['Other records'] = () => records(s, /secretarial|parent|discipline|health|library|transport/i);
    const panel = document.createElement('aside');
    panel.id = 'gsPanel';
    panel.innerHTML = `<button class="btn line sm" data-close style="float:right;">Close</button><h2>${esc(s.name)}</h2><div>${esc(s.admNo)} &middot; ${esc(classLabel(ck))} ${esc(s.section)}</div>
      <div class="tabs">${Object.keys(views).map(v => `<button class="btn line sm" data-view="${v}">${v}</button>`).join('')}</div><div data-body></div>`;
    const show = name => { panel.querySelector('[data-body]').innerHTML = views[name](); };
    panel.onclick = e => { if (e.target.dataset.close !== undefined) panel.remove(); else if (e.target.dataset.view) show(e.target.dataset.view); };
    document.body.appendChild(panel);
    show('Academic');
  }
  // Words that narrow the results, e.g. "adriel scores".
  const TYPES = { scores: /^(scores?|marks?|results?|exams?)$/, attendance: /^(attendance|absent|present|register)$/, finance: /^(finance|fees?|payments?|balance)$/, enrollment: /^(enrol\w*|admission)$/, report: /^(reports?|card)$/ };
  const marker = () => { const el = document.getElementById('gsChip'); if (el) el.remove(); };
  function clearFilter(redraw) {
    if (!document.getElementById('gsChip')) return;
    marker(); App.search = ''; App.paSearch = ''; TableUI.state('finLedgerTable', { pageSize: 20 }).search = '';
    if (redraw) renderCurrentPage();
  }
  // Open the module that holds the result, filtered to the pupil, and highlight the row.
  async function openSource(page, { s, ck }, extra) {
    remove('gsDrop'); remove('gsPanel'); marker();
    document.getElementById('globalSearch').value = '';
    App.currentClass = ck; App.search = s.name; App.paView = ck; App.paSearch = s.name;
    if (extra) extra();
    await goPage(page);
    // Finance opens on its dashboard, so switch to the pupil ledger once the page is up.
    if (page === 'finance') { App.finTab = 'ledger'; await renderFinance(); }
    const chip = document.createElement('button');
    chip.id = 'gsChip'; chip.className = 'btn sm';
    chip.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:8000;';
    chip.textContent = `Showing ${s.name} ✕`;
    chip.onclick = () => clearFilter(true);
    document.body.appendChild(chip);
    let tries = 0, searched = false;
    const find = () => {
      const row = [...document.querySelectorAll('#mainArea tbody tr')].find(tr => tr.textContent.includes(s.name) || [...tr.querySelectorAll('input')].some(i => i.value === s.name));
      if (row) { row.scrollIntoView({ block: 'center' }); row.style.outline = '3px solid #c9a13b'; return; }
      const box = document.querySelector('#mainArea input[type=search], #mainArea input[placeholder*="earch" i]');
      if (box && !searched && tries > 4) { searched = true; box.value = s.name; box.dispatchEvent(new Event('input', { bubbles: true })); }
      if (++tries < 25) setTimeout(find, 200);
    };
    find();
  }
  function hitsFor(p, exams) {
    const { s, ck } = p, hits = [];
    const hit = (type, page, title, text, extra) => { if (roleAllows(page)) hits.push({ type, title: `${s.name} — ${title}`, path: `${PAGE_TITLE[page] || page} › ${classLabel(ck)}`, text, go: () => openSource(page, p, extra) }); };
    const marks = Object.entries(s.scores || {}).filter(([, v]) => v.cat1 != null || v.cat2 != null);
    const snippet = marks.slice(0, 4).map(([su, v]) => `${su} ${v.cat1 ?? '-'}/${v.cat2 ?? '-'}`).join(', ');
    hit('enrollment', 'enrollment', 'Enrollment', `ID ${s.admNo || '-'} ${s.section || ''}`);
    if (marks.length) {
      const exam = exams.find(e => e.classKey === ck && e.termId === App.currentTermId);
      hit('scores', 'scoreentry', 'Scores', `${marks.length} subjects: ${snippet}`, () => { if (exam) { App.seSelectedExamId = exam.id; App.seSubjectSelectionExamId = ''; } });
      hit('scores', 'markschedule', 'Class Summary', 'Totals, percentage and grade');
      hit('report', 'reports', 'Report card', 'Term report');
    }
    const list = DB.store[`students:${App.currentTermId}:${ck}`] || [], at = list.findIndex(x => x.id === s.id), count = {};
    Object.values(DB.store[`attendance:${App.currentTermId}:${ck}`] || {}).forEach(day => { if (day[at]) count[day[at]] = (count[day[at]] || 0) + 1; });
    hit('attendance', 'pupilattendance', 'Attendance', Object.entries(count).map(([k, n]) => `${k} ${n}`).join(', ') || 'Nothing marked this term');
    if (FINANCE.includes(App.session.role)) {
      const fee = feeAccount(s, ck), paid = ((fee && fee.payments) || []).reduce((a, x) => a + (+x.amount || 0), 0);
      hit('finance', 'finance', 'Fees & finance', fee ? `Paid K ${paid} in ${(fee.payments || []).length} payment(s)` : 'No payments recorded this term',
        () => { Object.assign(TableUI.state('finLedgerTable', { pageSize: 20 }), { search: s.name, page: 1 }); });
    }
    return hits;
  }
  // Matching lines in the other registers (secretarial, finance, staff).
  function otherHits(q) {
    const out = [];
    for (const [key, value] of Object.entries(DB.store)) {
      const page = /^teachers$/.test(key) ? 'teachers' : /^secretarial/i.test(key) ? 'secretarial' : /^(finance|invoice|payment|supplier|purchase|payroll)/i.test(key) ? (FINANCE.includes(App.session.role) ? 'finance' : null) : /^inventory/i.test(key) ? 'inventory' : null;
      if (!page || !Array.isArray(value) || !roleAllows(page)) continue;
      for (const item of value) {
        const words = Object.values(item || {}).filter(v => typeof v === 'string' && v.length < 80);
        const found = words.find(v => v.toLowerCase().includes(q));
        if (found) out.push({ title: found, path: PAGE_TITLE[page] || page, text: words.filter(v => v !== found).slice(0, 3).join(' · '), go: () => { remove('gsDrop'); clearFilter(false); goPage(page); } });
        if (out.length >= 6) return out;
      }
    }
    return out;
  }
  let turn = 0;
  async function search(box) {
    const raw = box.value.trim().toLowerCase(), mine = ++turn;
    const words = raw.split(/\s+/).filter(Boolean);
    const wanted = Object.keys(TYPES).filter(t => words.some(w => TYPES[t].test(w)));
    const q = words.filter(w => !Object.values(TYPES).some(r => r.test(w))).join(' ');
    const people = q ? (await pupils()).filter(p => `${p.s.name} ${p.s.admNo || ''} ${p.s.previousAdmNo || ''}`.toLowerCase().includes(q)).slice(0, 5) : [];
    const exams = people.length ? await DB.get('examinations', []) : [];
    if (mine !== turn) return;
    remove('gsDrop');
    if (!raw) return;
    const results = [];
    people.forEach(p => {
      results.push(...hitsFor(p, exams).filter(h => !wanted.length || wanted.includes(h.type)));
      if (!wanted.length) results.push({ title: `${p.s.name} — All records`, path: `Profile › ${classLabel(p.ck)}`, text: 'Everything about this pupil on one side panel', go: () => openPanel(p) });
    });
    if (q) results.push(...otherHits(q));
    new Map([...document.querySelectorAll('.nav-item[data-page]')].map(n => [n.dataset.page, n.textContent.trim()])).forEach((label, page) => {
      if (page !== 'logout' && label.toLowerCase().includes(raw)) results.push({ title: label, path: 'Module', text: 'Open this module', go: () => { remove('gsDrop'); box.value = ''; clearFilter(false); goPage(page); } });
    });
    const drop = document.createElement('div');
    drop.id = 'gsDrop';
    const at = box.getBoundingClientRect(), width = Math.min(460, innerWidth - 16);
    drop.style.cssText = `top:${at.bottom + 4}px;left:${Math.max(8, Math.min(at.left, innerWidth - width - 8))}px;width:${width}px;`;
    results.slice(0, 40).forEach(r => {
      const b = document.createElement('button');
      b.type = 'button'; b.onclick = r.go;
      b.innerHTML = `<small style="opacity:.65;">${esc(r.path)}</small><div style="color:#1a4fb4;font-weight:600;text-decoration:underline;">${esc(r.title)}</div><small>${esc(r.text)}</small>`;
      drop.appendChild(b);
    });
    if (!drop.children.length) drop.innerHTML = '<div style="padding:10px 12px;">No match.</div>';
    document.body.appendChild(drop);
  }
  // Leaving through the menu drops the filter that a search result applied.
  document.addEventListener('click', e => { if (e.target.closest('.nav-item[data-page]')) clearFilter(false); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'globalSearch') { const first = document.querySelector('#gsDrop button'); if (first) first.click(); } });
  // Capture first, so the top bar no longer filters the page underneath.
  document.addEventListener('input', e => { if (e.target.id === 'globalSearch') { e.stopImmediatePropagation(); search(e.target); } }, true);
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#gsDrop,#globalSearch')) remove('gsDrop'); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { remove('gsDrop'); remove('gsPanel'); } });
})();

/* ---------- School sections ---------- */
const SCHOOL_SECTIONS = { ece: 'Nursery (ECE)', lower: 'Lower Primary', upper: 'Upper Primary' };
function schoolSectionOf(ck) {
  const chosen = SETTINGS && SETTINGS.schoolSections && SETTINGS.schoolSections[ck];
  if (chosen) return chosen;
  const grade = Number((String(ck).match(/^GRADE (\d)/) || [])[1]);
  return grade ? (grade <= 3 ? 'lower' : 'upper') : 'ece';
}
function renderSectionSettings(body) {
  if (!['Developer', 'Super Administrator', 'Administrator'].includes(App.session.role)) { body.innerHTML = '<div class="panel">Only administrators can change sections.</div>'; return; }
  body.innerHTML = `<div class="panel"><h2>School sections</h2><div class="panel-sub">Tick classes, choose their section, then Update. This groups classes. Marking scales are set under Grading System.</div>
    ${Object.entries(SCHOOL_SECTIONS).map(([k, label]) => `<h4>${label}</h4>${CLASS_ORDER.filter(ck => schoolSectionOf(ck) === k).map(ck => `<label style="display:inline-block;margin:0 14px 8px 0;"><input type="checkbox" value="${ck}" class="secPick"> ${classLabel(ck)}</label>`).join('') || '<div class="empty-note">No classes.</div>'}`).join('')}
    <div style="margin-top:12px;"><select id="secTarget">${Object.entries(SCHOOL_SECTIONS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select> <button class="btn sm" id="secApply">Update</button></div></div>`;
  document.getElementById('secApply').onclick = async () => {
    const picked = [...body.querySelectorAll('.secPick:checked')].map(c => c.value);
    if (!picked.length) return alert('Tick at least one class.');
    SETTINGS.schoolSections = { ...(SETTINGS.schoolSections || {}) };
    picked.forEach(ck => { SETTINGS.schoolSections[ck] = document.getElementById('secTarget').value; });
    await DB.set('settings', SETTINGS);
    renderSectionSettings(body);
  };
}

/* ---------- Custom grading: which classes are marked out of 100 or 150 ---------- */
const GRADING_CHOICES = { nursery: 'Nursery (100% system)', lower: 'Lower Primary (100% system)', upper: 'Upper Primary (150 system)' };
function renderCustomGrading(body) {
  const custom = SETTINGS.customGrading || { enabled: false, classes: {}, lists: {} };
  const listOf = ck => (custom.lists || {})[ck] || ((/^GRADE [4-7]$/.test(ck)) ? 'upper' : (/^GRADE [1-3]$/.test(ck) ? 'lower' : 'nursery'));
  body.insertAdjacentHTML('beforeend', `<div class="panel" id="customGrading"><h2>Custom grading system</h2>
    <label><input type="checkbox" id="cgOn" ${custom.enabled ? 'checked' : ''}> Use this custom grading system</label>
    <div class="panel-sub">When unticked, the default applies: Nursery and Grades 1–3 out of 100, Grades 4–7 out of 150. Terms in 2026 and earlier always keep the scale they were marked on (Grade 4 out of 100).</div>
    ${Object.entries(GRADING_CHOICES).map(([k, label]) => `<h4>${label}</h4>${CLASS_ORDER.filter(ck => listOf(ck) === k).map(ck => `<label style="display:inline-block;margin:0 14px 8px 0;"><input type="checkbox" class="cgPick" value="${ck}"> ${classLabel(ck)}</label>`).join('') || '<div class="empty-note">No classes.</div>'}`).join('')}
    <div style="margin-top:12px;">Move ticked classes to <select id="cgTarget">${Object.entries(GRADING_CHOICES).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select> <button class="btn sm" id="cgSave">Update</button></div></div>`);
  document.getElementById('cgSave').onclick = async () => {
    const enabled = document.getElementById('cgOn').checked, target = document.getElementById('cgTarget').value;
    const lists = { ...(custom.lists || {}) };
    body.querySelectorAll('.cgPick:checked').forEach(c => { lists[c.value] = target; });
    if (!confirm('Changing the grading system recalculates results for the affected classes in terms from 2027 onwards. Continue?')) return;
    const classes = Object.fromEntries(Object.entries(lists).map(([ck, k]) => [ck, k === 'upper' ? 'upper' : 'lower']));
    SETTINGS.customGrading = { enabled, lists, classes };
    await DB.set('settings', SETTINGS);
    document.getElementById('customGrading').remove();
    renderCustomGrading(body);
  };
}
