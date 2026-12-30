function defaultPeriods(){
  return [
    {id:'p1', start:'07:20', end:'08:00', isBreak:false},
    {id:'p2', start:'08:00', end:'08:40', isBreak:false},
    {id:'p3', start:'08:40', end:'09:20', isBreak:false},
    {id:'p4', start:'09:20', end:'10:00', isBreak:false},
    {id:'brk', start:'10:00', end:'10:20', isBreak:true},
    {id:'p5', start:'10:20', end:'11:00', isBreak:false},
    {id:'p6', start:'11:00', end:'11:40', isBreak:false},
    {id:'p7', start:'11:40', end:'12:20', isBreak:false},
  ];
}
async function renderTimetable(){
  const main = document.getElementById('mainArea');
  const ck = App.currentClass;
  const days = ['Monday','Tuesday','Wednesday','Thursday','Friday'];
  const saved = await DB.get('savedTimetables', []);
  const editingId = App.ttEditingId || null;
  let tt;
  if(editingId){
    const found = saved.find(t=>t.id===editingId);
    tt = found ? JSON.parse(JSON.stringify(found)) : { id: uid(), name:'Class Timetable', academicYear: SETTINGS.academicYear, term: currentTermName(), classKey: ck, periods: defaultPeriods(), grid:{}, createdAt: Date.now() };
  } else {
    tt = { id: uid(), name:'Class Timetable', academicYear: SETTINGS.academicYear, term: currentTermName(), classKey: ck, periods: defaultPeriods(), grid:{}, createdAt: Date.now() };
  }
  tt.periods = tt.periods && tt.periods.length ? tt.periods : defaultPeriods();

  main.innerHTML = `
    <div class="page-head"><div><h1>Timetable</h1><div class="meta">Build a timetable, then save it to the list below</div></div>
      <div class="head-actions"><button class="btn line sm" id="newTtBtn">+ New timetable</button></div></div>
    <div class="panel">
      <h2>Saved timetables</h2>
      <div class="table-wrap"><table>
        <thead><tr><th class="sn-th">SN</th><th class="left">Name</th><th>Year</th><th>Term</th><th>Class</th><th>Created</th><th></th></tr></thead>
        <tbody>${saved.map((t,i)=>`<tr><td class="sn-cell">${i+1}</td><td class="name-cell">${t.name}</td><td class="num">${t.academicYear||'—'}</td>
          <td class="num">${t.term||'—'}</td><td class="num">${CLASS_LABEL[t.classKey]?CLASS_LABEL[t.classKey].replace(/&mdash;/g,'-'):t.classKey}</td><td class="num">${new Date(t.createdAt).toLocaleDateString()}</td>
          <td>
            <button class="edit-col-btn" data-openTt="${t.id}">Open</button>
            <button class="edit-col-btn" data-printTt="${t.id}">Print</button>
            <button class="edit-col-btn" data-dupTt="${t.id}">Duplicate</button>
            <button class="del-col-btn" data-delTt="${t.id}">Delete</button>
          </td></tr>`).join('') || `<tr><td colspan="7" style="text-align:center;padding:16px;color:var(--ink-soft);">No timetables saved yet &mdash; build one below.</td></tr>`}</tbody>
      </table></div>
    </div>
    <div class="panel">
      <h2>${editingId? 'Editing: '+tt.name : 'New timetable'}</h2>
      <div class="field-grid">
        <div class="field"><label>Timetable name / type</label>
          <select id="ttTitle">
            <option value="Class Timetable" ${tt.name==='Class Timetable'?'selected':''}>Class Timetable</option>
            <option value="Examination Timetable" ${tt.name==='Examination Timetable'?'selected':''}>Examination Timetable</option>
            <option value="__custom__" ${!['Class Timetable','Examination Timetable'].includes(tt.name)?'selected':''}>Custom&hellip;</option>
          </select>
          <input type="text" id="ttTitleCustom" placeholder="Custom name" value="${!['Class Timetable','Examination Timetable'].includes(tt.name)?escAttr(tt.name):''}" style="margin-top:6px; display:${!['Class Timetable','Examination Timetable'].includes(tt.name)?'block':'none'};">
        </div>
        <div class="field"><label>Class</label><select id="ttClass">${ALL_CLASS_ORDER.map(k=>`<option value="${k}" ${k===tt.classKey?'selected':''}>${CLASS_LABEL[k].replace(/&mdash;/g,'-')}</option>`).join('')}</select></div>
        <div class="field"><label>Academic year</label><input type="text" id="ttYear" value="${escAttr(tt.academicYear||'')}"></div>
      </div>
    </div>
    <div class="panel">
      <h2>Periods</h2>
      <div class="panel-sub">Define your own period times. Tick "Break" for any row that isn't a teaching period &mdash; it can go anywhere in the sequence.</div>
      <div id="periodRows">
        ${tt.periods.map((p,i)=>`<div class="color-row" style="margin-bottom:6px;" data-pid="${p.id}">
          <input type="time" data-pfield="start" value="${p.start}" style="padding:5px 7px;border:1px solid var(--line);border-radius:6px;">
          <span>&ndash;</span>
          <input type="time" data-pfield="end" value="${p.end}" style="padding:5px 7px;border:1px solid var(--line);border-radius:6px;">
          <label style="font-size:12px;margin-left:8px;"><input type="checkbox" data-pfield="isBreak" ${p.isBreak?'checked':''}> Break</label>
          <button class="del-col-btn" data-delperiod="${p.id}" style="margin-left:10px;">Remove</button>
        </div>`).join('')}
      </div>
      <button class="btn line sm" id="addPeriodBtn">+ Add period</button>
    </div>
    <div class="panel"><div class="table-wrap"><table id="ttTable">
      <thead><tr><th class="left">Time</th>${days.map(d=>`<th>${d}</th>`).join('')}</tr></thead>
      <tbody>${tt.periods.map(p=>`<tr><td class="left" style="font-weight:600;white-space:nowrap;">${p.start}&ndash;${p.end}${p.isBreak?' (Break)':''}</td>
        ${days.map(d=>{ const cellKey=p.id+'::'+d; const val = tt.grid[cellKey]||'';
          return `<td class="subj-cell">${p.isBreak? '<span style="color:var(--ink-soft);font-size:11px;">Break</span>' : `<input type="text" data-cell="${cellKey}" value="${escAttr(val)}" placeholder="Subject / teacher" style="width:110px;">`}</td>`;
        }).join('')}</tr>`).join('')}</tbody>
    </table></div></div>
    <div class="modal-actions"><button class="btn sm" id="saveTimetableBtn">Save timetable</button></div>
  `;
  document.getElementById('newTtBtn').onclick = ()=>{ App.ttEditingId = null; renderTimetable(); };
  optionalChangeTarget('ttTitle').onchange = (e)=>{
    document.getElementById('ttTitleCustom').style.display = e.target.value==='__custom__' ? 'block' : 'none';
  };
  document.getElementById('addPeriodBtn').onclick = ()=>{
    tt.periods.push({id:'p_'+Date.now(), start:'12:20', end:'13:00', isBreak:false});
    App.ttDraft = tt; App.ttEditingId = tt.id; renderTimetableDraft(tt);
  };
  document.querySelectorAll('[data-delperiod]').forEach(btn=> btn.addEventListener('click', ()=>{
    if(!confirm('Are you sure you want to remove this period?')) return;
    tt.periods = tt.periods.filter(p=>p.id!==btn.dataset.delperiod);
    App.ttDraft = tt; App.ttEditingId = tt.id; renderTimetableDraft(tt);
  }));
  document.getElementById('saveTimetableBtn').onclick = async ()=>{
    const titleSel = document.getElementById('ttTitle').value;
    tt.name = titleSel==='__custom__' ? (document.getElementById('ttTitleCustom').value.trim() || 'Custom Timetable') : titleSel;
    tt.classKey = document.getElementById('ttClass').value;
    tt.academicYear = document.getElementById('ttYear').value.trim();
    tt.term = currentTermName();
    document.querySelectorAll('#periodRows [data-pid]').forEach(row=>{
      const p = tt.periods.find(x=>x.id===row.dataset.pid); if(!p) return;
      p.start = row.querySelector('[data-pfield="start"]').value;
      p.end = row.querySelector('[data-pfield="end"]').value;
      p.isBreak = row.querySelector('[data-pfield="isBreak"]').checked;
    });
    document.querySelectorAll('[data-cell]').forEach(inp=>{ if(inp.value.trim()) tt.grid[inp.dataset.cell]=inp.value.trim(); else delete tt.grid[inp.dataset.cell]; });
    const idx = saved.findIndex(t=>t.id===tt.id);
    if(idx>=0) saved[idx] = tt; else saved.push(tt);
    await DB.set('savedTimetables', saved);
    await logAction(`Saved timetable "${tt.name}" for ${CLASS_LABEL[tt.classKey]}`);
    App.ttEditingId = tt.id;
    alert('Saved.');
    renderTimetable();
  };
  document.querySelectorAll('[data-openTt]').forEach(btn=> btn.addEventListener('click', ()=>{ App.ttEditingId = btn.dataset.openTt; renderTimetable(); }));
  document.querySelectorAll('[data-printTt]').forEach(btn=> btn.addEventListener('click', ()=>{
    const t = saved.find(x=>x.id===btn.dataset.printTt); if(!t) return;
    const html = `<h1>${t.name}</h1><div class="meta">${CLASS_LABEL[t.classKey]?CLASS_LABEL[t.classKey].replace(/&mdash;/g,'-'):t.classKey} &middot; ${t.academicYear||''} ${t.term||''}</div>
      <table><thead><tr><th class="left">Time</th>${days.map(d=>`<th>${d}</th>`).join('')}</tr></thead>
      <tbody>${t.periods.map(p=>`<tr><td class="left">${p.start}&ndash;${p.end}${p.isBreak?' (Break)':''}</td>${days.map(d=>`<td>${t.grid[p.id+'::'+d]||(p.isBreak?'Break':'')}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    Export.printSection(html, t.name);
  }));
  document.querySelectorAll('[data-dupTt]').forEach(btn=> btn.addEventListener('click', async ()=>{
    const t = saved.find(x=>x.id===btn.dataset.dupTt); if(!t) return;
    const copy = JSON.parse(JSON.stringify(t)); copy.id = uid(); copy.name = t.name + ' (copy)'; copy.createdAt = Date.now();
    saved.push(copy); await DB.set('savedTimetables', saved);
    await logAction(`Duplicated timetable "${t.name}"`);
    renderTimetable();
  }));
  document.querySelectorAll('[data-delTt]').forEach(btn=> btn.addEventListener('click', async ()=>{
    if(!confirm('Delete this saved timetable? This cannot be undone.')) return;
    const remaining = saved.filter(t=>t.id!==btn.dataset.delTt);
    await DB.set('savedTimetables', remaining);
    await logAction('Deleted a saved timetable');
    if(App.ttEditingId===btn.dataset.delTt) App.ttEditingId = null;
    renderTimetable();
  }));

  function renderTimetableDraft(draftTt){
    // Re-render just the periods + grid sections in place without losing unsaved header edits
    App.ttDraft = draftTt;
    const nameVal = document.getElementById('ttTitle').value==='__custom__' ? document.getElementById('ttTitleCustom').value : document.getElementById('ttTitle').value;
    draftTt.name = nameVal || draftTt.name;
    renderTimetable();
  }
}
