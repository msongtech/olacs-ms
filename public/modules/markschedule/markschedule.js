async function renderMarkSchedule(){
  const main = document.getElementById('mainArea');
  if(MOCK_ORDER.includes(App.currentClass)) App.currentClass = 'GRADE 1';
  const ck = App.currentClass;
  const subjects = subjectsFor(ck);
  let students = await loadClassData(App.currentTermId, ck);
  const bestSixMode = BEST_SIX_CLASSES.has(ck);
  const maxScore = Calc.maxScoreFor(ck);

  let rows = students.map((s,i)=>({s,i})).filter(r=>matchesSearch(r.s));
  const computed = rows.map(r=> ({...r, c: computeStudent(r.s, subjects, ck)}));
  computed.sort((a,b)=>{
    let av,bv; const col = App.sort.col, dir = App.sort.dir;
    if(col==='name'){ av=a.s.name.toLowerCase(); bv=b.s.name.toLowerCase(); }
    else if(col==='overall'){ av=a.c.overall??-1; bv=b.c.overall??-1; }
    else if(col==='total'){ av=a.c.total??-1; bv=b.c.total??-1; }
    else if(col.includes('::')){
      const [su, part] = col.split('::'); const si = subjects.indexOf(su);
      const sc1 = (a.s.scores&&a.s.scores[su])||{}, sc2=(b.s.scores&&b.s.scores[su])||{};
      if(part==='mid'){ av=sc1.cat1??-1; bv=sc2.cat1??-1; }
      else if(part==='end'){ av=sc1.cat2??-1; bv=sc2.cat2??-1; }
      else { av=a.c.subjRaw[si]??-1; bv=b.c.subjRaw[si]??-1; }
    } else { av=0; bv=0; }
    if(av<bv) return -1*dir; if(av>bv) return 1*dir; return 0;
  });
  const posMap = Calc.ranked(computed.map(r=>r.c), c=>c.overall);
  const msPag = TableUI.state('msTable', {pageSize:20});
  const msPageInfo = TableUI.paginate(computed, msPag);
  const arrow = c => App.sort.col===c ? (App.sort.dir>0?' \u25B2':' \u25BC') : '';
  const classAvg = (()=>{ const vals = computed.map(r=>r.c.overall).filter(v=>typeof v==='number'); return vals.length? Calc.round1(vals.reduce((a,b)=>a+b,0)/vals.length):null; })();
  const subjClassAvgs = subjects.map((su,si)=>{ const vals=computed.map(r=>r.c.subjRaw[si]).filter(v=>typeof v==='number'); return vals.length? Calc.round1(vals.reduce((a,b)=>a+b,0)/vals.length):null; });

  App.msColsHidden = App.msColsHidden || { subjects:{}, total:false, overall:false, grade:false };
  const visSubjIdx = subjects.map((su,si)=>si).filter(si=> !App.msColsHidden.subjects[subjects[si]]);
  const totalLabel = bestSixMode ? 'Total Marks (Best 6)' : 'Total';

  main.innerHTML = `
    <div class="class-strip" id="classStrip">${groupChips(ck, {hideExam:true})}</div>
    <div class="page-head">
      <div><h1>${CLASS_LABEL[ck]} &mdash; Class Summary</h1><div class="meta">${students.length} pupils &middot; <b>${currentTermName()}</b> &middot; ${subjects.length} subjects &middot; scored out of ${maxScore}${bestSixMode?' &middot; results based on Best Six subjects only (incl. SP1/SP2)':''}</div></div>
      <div class="head-actions">
        <button class="btn line sm" id="resetFiltersBtn">Reset filters</button>
        <button class="btn line sm" id="hideColsBtn">Hide/Show columns</button>
        <button class="btn line sm" id="printMsBtn">Print</button>
        <button class="btn line sm" id="exportMsExcelBtn">Export Excel</button>
        <button class="btn line sm" id="exportMsPdfBtn">Export PDF</button>
        <button class="btn ${App.bulkEdit?'gold':'line'} sm" id="bulkEditBtn">${App.bulkEdit? '✓ Done editing' : '✎ Bulk edit scores'}</button>
      </div>
    </div>
    <div class="empty-note">&#8505;&nbsp; Pupils are enrolled and edited (name, admission no., section, personal details) only in <b>Enrollment</b>. This page edits scores and term records only.</div>
    <div class="panel" id="hideColsPanel" style="display:none;">
      <div class="panel-sub">Untick a subject or summary column to hide it from this view, printing and exporting. Grades and rankings are always calculated from every subject${bestSixMode?" (Best Six, for this class)":''}, regardless of what's shown here.</div>
      ${subjects.map(su=>`<label style="font-size:12.5px;margin-right:14px;display:inline-block;margin-bottom:6px;"><input type="checkbox" data-hidesubj="${su}" ${App.msColsHidden.subjects[su]?'':'checked'}> ${su}</label>`).join('')}
      <br>
      <label style="font-size:12.5px;margin-right:14px;"><input type="checkbox" data-hidesum="total" ${App.msColsHidden.total?'':'checked'}> ${totalLabel}</label>
      <label style="font-size:12.5px;margin-right:14px;"><input type="checkbox" data-hidesum="overall" ${App.msColsHidden.overall?'':'checked'}> Overall %</label>
      <label style="font-size:12.5px;margin-right:14px;"><input type="checkbox" data-hidesum="grade" ${App.msColsHidden.grade?'':'checked'}> Grade</label>
    </div>
    <div class="stat-grid">
      <div class="stat-card"><div class="label">Pupils</div><div class="value">${students.length}</div></div>
      <div class="stat-card"><div class="label">Class average</div><div class="value">${classAvg!==null? classAvg+'<small>%</small>':'—'}</div></div>
      <div class="stat-card"><div class="label">Subjects</div><div class="value">${subjects.length}</div></div>
      ${bestSixMode? `<div class="stat-card"><div class="label">Best six max</div><div class="value">${maxScore*6}<small>pts</small></div></div>`:''}
    </div>
    ${App.bulkEdit ? `<div class="empty-note">&#9998;&nbsp; Bulk edit is on. Type a score (max ${maxScore} per field), then press <b>Enter</b> or <b>&darr;</b> to move to the same field for the next pupil. A red box means the score is too high.</div>` : ''}
    ${!students.length ? `<div class="empty-note">No pupils in ${CLASS_LABEL[ck]} for ${currentTermName()} yet. Enroll pupils from the Enrollment page.</div>` : ''}
    <div class="panel" style="padding-bottom:6px;">
      <div class="table-wrap freeze-col">
        <table id="msTable">
          <thead>
            <tr>
              <th class="sn-th">SN</th>
              <th class="left" data-col="name">Name${arrow('name')}</th>
              ${visSubjIdx.map(si=>`<th class="subj-group-th" colspan="3" title="${subjName(subjects[si])}">${subjects[si]}</th>`).join('')}
              ${!App.msColsHidden.total? `<th data-col="total">${totalLabel}${arrow('total')}</th>`:''}
              ${!App.msColsHidden.overall? `<th data-col="overall">Overall %${arrow('overall')}</th>`:''}
              <th>Pos</th>${!App.msColsHidden.grade? '<th>Grade</th>':''}<th>Actions</th>
            </tr>
            <tr class="subrow">
              <th></th><th></th>
              ${visSubjIdx.map(si=>{ const su=subjects[si]; return `<th class="subj-group-th" data-col="${su}::mid">Mid${arrow(su+'::mid')}</th><th class="subj-group-th" data-col="${su}::end">End${arrow(su+'::end')}</th><th class="subj-group-th" data-col="${su}::avg">Avg${arrow(su+'::avg')}</th>`; }).join('')}
              <th></th><th></th><th></th><th></th><th></th>
            </tr>
          </thead>
          <tbody id="msBody"></tbody>
          <tfoot><tr>
            <td></td><td class="left">Class average</td>
            ${visSubjIdx.map(si=>`<td colspan="3">${subjClassAvgs[si]!==null? subjClassAvgs[si]:'—'}</td>`).join('')}
            <td colspan="4"></td>
          </tr></tfoot>
        </table>
      </div>
      ${TableUI.paginationHtml('msTable', msPageInfo)}
    </div>
    <div class="footer-note" style="margin-top:0;">Click a pupil's name to edit their scores and view/print their report card.</div>
  `;

  document.getElementById('resetFiltersBtn').onclick = ()=>{ App.search=''; App.sort={col:'name',dir:1}; document.getElementById('globalSearch').value=''; renderMarkSchedule(); };

  const tbody = document.getElementById('msBody');
  tbody.innerHTML = msPageInfo.pageRows.map((r)=>{
    const ord = computed.indexOf(r);
    const s=r.s, c=r.c, i=r.i;
    const g = c.grade;
    const subjCells = visSubjIdx.map(si=>{
      const su = subjects[si];
      if(!studentTakesSubject(s, ck, su)){
        return `<td class="subj-cell subj-na">N/A</td><td class="subj-cell subj-na">N/A</td><td class="num subj-na">N/A</td>`;
      }
      const sc=(s.scores&&s.scores[su])||{};
      if(App.bulkEdit){
        return `<td class="subj-cell"><input type="number" min="0" max="${maxScore}" data-role="score" data-i="${i}" data-subj="${su}" data-cat="cat1" value="${sc.cat1??''}"></td>
                <td class="subj-cell"><input type="number" min="0" max="${maxScore}" data-role="score" data-i="${i}" data-subj="${su}" data-cat="cat2" value="${sc.cat2??''}"></td>
                <td class="num" data-avgcell="${su}">${c.subjRaw[si]??'—'}</td>`;
      }
      return `<td class="num">${sc.cat1??'—'}</td><td class="num">${sc.cat2??'—'}</td><td class="num">${c.subjRaw[si]??'—'}</td>`;
    }).join('');
    return `<tr data-i="${i}">
      <td class="sn-cell">${ord+1}</td>
      <td class="name-cell freeze-name" ${App.bulkEdit?'':`data-open="${i}"`}>${s.name}</td>
      ${subjCells}
      ${!App.msColsHidden.total? `<td class="num">${c.total!==null?c.total:'—'}</td>`:''}
      ${!App.msColsHidden.overall? `<td class="num">${c.overall!==null?c.overall+'%':'—'}</td>`:''}
      <td class="num">${posMap[computed.findIndex(x=>x.i===i)] ?? '—'}</td>
      ${!App.msColsHidden.grade? `<td><span class="badge grade-${g.cls}">${g.l}</span></td>`:''}
      <td>${App.bulkEdit? '' : `<button class="edit-col-btn" data-edit="${i}">Edit scores</button>`} <button class="edit-col-btn" data-report-details="${i}">Edit report details</button></td>
    </tr>`;
  }).join('');
  TableUI.wire('msTable', renderMarkSchedule);

  wireClassChips(()=>{ App.sort={col:'name',dir:1}; renderMarkSchedule(); });
  document.getElementById('bulkEditBtn').onclick = ()=>{ App.bulkEdit = !App.bulkEdit; renderMarkSchedule(); };
  document.getElementById('hideColsBtn').onclick = ()=>{ const p=document.getElementById('hideColsPanel'); p.style.display = p.style.display==='none'?'block':'none'; };
  document.querySelectorAll('[data-hidesubj]').forEach(cb=> cb.addEventListener('change', ()=>{ App.msColsHidden.subjects[cb.dataset.hidesubj] = !cb.checked; renderMarkSchedule(); }));
  document.querySelectorAll('[data-hidesum]').forEach(cb=> cb.addEventListener('change', ()=>{ App.msColsHidden[cb.dataset.hidesum] = !cb.checked; renderMarkSchedule(); }));
  document.getElementById('printMsBtn').onclick = ()=>{
    // Print exactly the formatted table — no Edit buttons, no live bulk-edit inputs (their
    // current value is swapped in as plain text) — with borders preserved and font size
    // reduced automatically for wide tables rather than wrapping cell text (Export.printSection).
    const clone = document.getElementById('msTable').cloneNode(true);
    clone.querySelectorAll('button, .edit-col-btn').forEach(el=> el.closest('td') ? el.closest('td').remove() : el.remove());
    clone.querySelectorAll('input[data-role="score"]').forEach(inp=>{ const td = document.createElement('td'); td.className='num'; td.textContent = inp.value || '—'; inp.parentNode.replaceWith(td); });
    clone.querySelectorAll('th:last-child, td:last-child').forEach(el=>{ if(el.children.length===0 && el.textContent.trim()==='' && el===el.parentNode.lastElementChild && el.parentNode.children.length > visSubjIdx.length*3+4) el.remove(); });
    Export.printSection(`<h1>${CLASS_LABEL[ck].replace(/&mdash;/g,'-')} &mdash; Class Summary</h1><div class="meta">${currentTermName()}</div><div style="font-size:9.5px;">${clone.outerHTML}</div>`, 'Class Summary');
  };
  document.getElementById('exportMsExcelBtn').onclick = ()=>{
    const headers = ['Name']; visSubjIdx.forEach(si=>{ headers.push(subjects[si]+' Mid', subjects[si]+' End', subjects[si]+' Avg'); });
    if(!App.msColsHidden.total) headers.push(totalLabel); if(!App.msColsHidden.overall) headers.push('Overall %');
    headers.push('Position'); if(!App.msColsHidden.grade) headers.push('Grade');
    const rows = computed.map((r,ord)=>{
      const row = [r.s.name];
      visSubjIdx.forEach(si=>{ const sc=(r.s.scores&&r.s.scores[subjects[si]])||{}; row.push(sc.cat1??'', sc.cat2??'', r.c.subjRaw[si]??''); });
      if(!App.msColsHidden.total) row.push(r.c.total??''); if(!App.msColsHidden.overall) row.push(r.c.overall??'');
      row.push(posMap[computed.findIndex(x=>x.i===r.i)]??''); if(!App.msColsHidden.grade) row.push(r.c.grade.l);
      return row;
    });
    Export.toExcel(headers, rows, `Class_Summary_${CLASS_LABEL[ck].replace(/&mdash;| /g,'_')}`, 'Class Summary');
  };
  document.getElementById('exportMsPdfBtn').onclick = ()=>{
    const shown = visSubjIdx.map(si=>subjects[si]);
    markSchedulePdf({ title: `${CLASS_LABEL[ck].replace(/&mdash;/g,'-')} - Mark Schedule`, term: currentTermName(), shown, totalLabel,
      hidden: App.msColsHidden, classAvg,
      rows: computed.map(r=>({ name: r.s.name, total: r.c.total, overall: r.c.overall, grade: r.c.grade.l,
        cells: visSubjIdx.map(si=>{ const su=subjects[si]; if(!studentTakesSubject(r.s, ck, su)) return ['N/A','N/A','N/A'];
          const sc=(r.s.scores&&r.s.scores[su])||{}; return [sc.cat1??'', sc.cat2??'', r.c.subjRaw[si]??'']; }) })),
      file: `Mark_Schedule_${CLASS_LABEL[ck].replace(/&mdash;| /g,'_')}` });
  };
  document.querySelectorAll('thead th[data-col]').forEach(th=>{
    th.addEventListener('click', ()=>{ const c=th.dataset.col; if(App.sort.col===c) App.sort.dir*=-1; else App.sort={col:c,dir:1}; renderMarkSchedule(); });
  });
  document.querySelectorAll('[data-open]').forEach(td=> td.addEventListener('click', ()=>openScoreModal(ck, +td.dataset.open, renderMarkSchedule)));
  document.querySelectorAll('[data-edit]').forEach(btn=> btn.addEventListener('click', ()=>openScoreModal(ck, +btn.dataset.edit, renderMarkSchedule)));
  document.querySelectorAll('[data-report-details]').forEach(btn=>{
    btn.disabled = !roleAllows('scoreentry');
    btn.onclick = ()=>openStudentTermDetailsModal(students[+btn.dataset.reportDetails], App.currentTermId, ck, ()=>renderMarkSchedule());
  });
  if(App.bulkEdit) wireBulkEdit(ck, students, subjects);
}

function markScoreValidity(inp, maxScore){
  const val = parseFloat(inp.value);
  const invalid = inp.value!=='' && (isNaN(val) || val<0 || val>maxScore);
  inp.classList.toggle('score-invalid', invalid);
  inp.title = invalid ? `Score entered exceeds the maximum allowed score of ${maxScore}.` : '';
  return !invalid;
}

function wireBulkEdit(ck, students, subjects){
  const scoreInputs = Array.from(document.querySelectorAll('input[data-role="score"]'));
  const colGroups = {};
  scoreInputs.forEach(inp=>{ const key = inp.dataset.subj+'::'+inp.dataset.cat; (colGroups[key]=colGroups[key]||[]).push(inp); });
  const maxScore = Calc.maxScoreFor(ck);
  scoreInputs.forEach(inp=>{
    markScoreValidity(inp, maxScore);
    inp.addEventListener('input', ()=> markScoreValidity(inp, maxScore));
    inp.addEventListener('change', async ()=>{
      const i=+inp.dataset.i, subj=inp.dataset.subj, cat=inp.dataset.cat;
      if(!markScoreValidity(inp, maxScore)){ alert(`Score entered exceeds the maximum allowed score of ${maxScore}.`); inp.focus(); return; }
      const val = inp.value===''? null : Math.max(0, Math.min(maxScore, parseFloat(inp.value)));
      students[i].scores = students[i].scores || {}; students[i].scores[subj] = students[i].scores[subj]||{};
      students[i].scores[subj][cat] = val;
      await saveClassData(App.currentTermId, ck);
      updateRowComputed(i, subjects, students[i], ck);
    });
    inp.addEventListener('keydown', e=>{
      const key = inp.dataset.subj+'::'+inp.dataset.cat; const group = colGroups[key]; const idx = group.indexOf(inp);
      if(e.key==='Enter' || e.key==='ArrowDown'){
        if(!markScoreValidity(inp, maxScore)){ e.preventDefault(); alert(`Score entered exceeds the maximum allowed score of ${maxScore}.`); return; }
        e.preventDefault(); const next=group[idx+1]; if(next){next.focus(); next.select();} else inp.blur();
      }
      else if(e.key==='ArrowUp'){ e.preventDefault(); const prev=group[idx-1]; if(prev){prev.focus(); prev.select();} }
    });
  });
}
function updateRowComputed(i, subjects, student, ck){
  const tr = document.querySelector(`#msBody tr[data-i="${i}"]`); if(!tr) return;
  const c = computeStudent(student, subjects, ck);
  subjects.forEach((su,si)=>{ const cell = tr.querySelector(`[data-avgcell="${su}"]`); if(cell) cell.textContent = c.subjRaw[si]??'—'; });
  const numCells = tr.querySelectorAll('td.num');
  if(numCells.length>=2){ numCells[numCells.length-2].textContent = c.total!==null?c.total:'—'; numCells[numCells.length-1].textContent = c.overall!==null?c.overall+'%':'—'; }
  const badge = tr.querySelector('.badge'); if(badge){ const g=c.grade; badge.className='badge grade-'+g.cls; badge.textContent=g.l; }
}

/* A4 landscape mark schedule: every column fits the page width; long classes continue with the headings repeated. */
function markSchedulePdf({ title, term, shown, totalLabel, hidden, classAvg, rows, file }){
  if(!window.jspdf){ alert('PDF library did not load. Check your connection and try again.'); return; }
  const doc = new window.jspdf.jsPDF({ orientation:'landscape', unit:'mm', format:'a4' });
  const tail = [!hidden.total && totalLabel.replace('Total Marks','Total'), !hidden.overall && '%', !hidden.grade && 'Grade'].filter(Boolean);
  const pageW = 297, margin = 6, snW = 6, nameW = 34, tailW = 9;
  const numW = (pageW - margin*2 - snW - nameW - tail.length*tailW) / Math.max(1, shown.length*3);
  const fontSize = Math.max(3.5, Math.min(7.5, (numW - 1) / 1.05)); // shrinks as subjects are added
  const head = [
    [{content:'SN', rowSpan:2}, {content:'Name', rowSpan:2}, ...shown.map(s=>({content:s, colSpan:3})), ...tail.map(t=>({content:t, rowSpan:2}))],
    shown.flatMap(()=>['Mid','End','Avg'])
  ];
  const tailOf = r => [!hidden.total && (r.total??''), !hidden.overall && (r.overall!=null?r.overall+'%':''), !hidden.grade && r.grade].filter(v=>v!==false);
  const body = rows.map((r,i)=>[i+1, r.name, ...r.cells.flat(), ...tailOf(r)]);
  const mean = list => { const n=list.filter(v=>typeof v==='number'); return n.length? Calc.round1(n.reduce((a,b)=>a+b,0)/n.length) : ''; };
  const foot = [['', 'Class average', ...shown.flatMap((_,s)=>[0,1,2].map(k=>mean(rows.map(r=>r.cells[s][k])))),
    ...[!hidden.total && mean(rows.map(r=>r.total)), !hidden.overall && (classAvg!=null?classAvg+'%':''), !hidden.grade && ''].filter(v=>v!==false)]];
  const columnStyles = { 0:{cellWidth:snW}, 1:{cellWidth:nameW, halign:'left'} };
  for(let c=0; c<shown.length*3; c++) columnStyles[c+2] = { cellWidth:numW };
  tail.forEach((_,k)=>{ columnStyles[2+shown.length*3+k] = { cellWidth:tailW }; });
  doc.autoTable({ head, body, foot, theme:'grid', showHead:'everyPage', showFoot:'lastPage', rowPageBreak:'avoid',
    margin:{ left:margin, right:margin, top:22, bottom:9 }, columnStyles,
    styles:{ fontSize, cellPadding:0.45, halign:'center', valign:'middle', overflow:'linebreak', lineColor:[150,150,150], lineWidth:0.1 },
    headStyles:{ fillColor:[110,31,43], textColor:255 }, footStyles:{ fillColor:[240,230,205], textColor:20 },
    didDrawPage: data => {
      doc.setFontSize(12); doc.text(String((SETTINGS && SETTINGS.schoolName) || 'School'), pageW/2, 9, {align:'center'});
      doc.setFontSize(9.5); doc.text(`${title}  |  ${term}  |  Pupils: ${rows.length}  |  Class average: ${classAvg!=null?classAvg+'%':'-'}`, pageW/2, 15, {align:'center'});
      doc.setFontSize(7); doc.text(`Page ${data.pageNumber}`, pageW-margin, 206, {align:'right'});
    }
  });
  doc.save(file + '.pdf');
}
