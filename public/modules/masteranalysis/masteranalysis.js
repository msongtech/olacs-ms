async function renderMasterAnalysis(){
  const main = document.getElementById('mainArea');
  main.innerHTML = `<div style="text-align:center;padding:40px;color:var(--ink-soft);">Crunching numbers&hellip;</div>`;
  const rows = [];
  const subjectStats = {}; // code -> {label, byClass: {ck: {vals:[], count}}}
  for(const ck of ALL_CLASS_ORDER){
    const students = await loadClassData(App.currentTermId, ck);
    const subjects = subjectsFor(ck);
    const computed = students.map(s=>({s, c:computeStudent(s, subjectsForStudent(s, ck), ck)}));
    const overalls = computed.map(x=>x.c.overall).filter(v=>typeof v==='number');
    const avg = overalls.length? Calc.round1(overalls.reduce((a,b)=>a+b,0)/overalls.length):null;
    const passMark = Calc.passMarkFor(ck);
    const pass = overalls.filter(v=>v>=passMark).length;
    const fail = overalls.length - pass;
    const passRate = overalls.length? Calc.round1(pass/overalls.length*100):null;
    const top = overalls.length? Math.max(...overalls):null;
    const bandCounts = {};
    computed.forEach(x=>{ if(typeof x.c.overall==='number'){ const g=x.c.grade.l; bandCounts[g]=(bandCounts[g]||0)+1; } });
    rows.push({ck, count:students.length, avg, pass, fail, passRate, top, bandCounts});

    // Only pupils who actually take a given subject (i.e. every core subject, plus optional
    // subjects each pupil opted into) contribute to that subject's stats — matched by subject
    // code rather than array position, since each pupil's own subject list can differ in length.
    subjects.forEach(su=>{
      const pcts = computed.map(x=>{
        const list = subjectsForStudent(x.s, ck);
        const idx = list.indexOf(su);
        return idx===-1 ? null : x.c.subjPct[idx];
      }).filter(v=>typeof v==='number');
      if(!pcts.length) return;
      subjectStats[su] = subjectStats[su] || {label: subjName(su), byClass:{}};
      subjectStats[su].byClass[ck] = {
        avg: Calc.round1(pcts.reduce((a,b)=>a+b,0)/pcts.length),
        high: Calc.round1(Math.max(...pcts)),
        low: Calc.round1(Math.min(...pcts)),
        passRate: Calc.round1(pcts.filter(p=>p>=Calc.passMarkFor(ck)).length/pcts.length*100)
      };
    });
  }
  const gradedRows = rows.filter(r=>r.count>0);
  const schoolAvg = (()=>{ const v=gradedRows.map(r=>r.avg).filter(x=>x!==null); return v.length? Calc.round1(v.reduce((a,b)=>a+b,0)/v.length):null; })();
  const totalPass = rows.reduce((a,r)=>a+r.pass,0), totalFail = rows.reduce((a,r)=>a+r.fail,0);
  const subjectCodes = Object.keys(subjectStats);
  const classesWithSubject = ck2 => subjectCodes.filter(su=>subjectStats[su].byClass[ck2]);
  // Subject comparison split into two tables (first half / second half of subjects) so
  // neither table gets too wide to read or print cleanly — applies on screen, print and PDF.
  const halfPoint = Math.ceil(subjectCodes.length/2);
  const codesA = subjectCodes.slice(0, halfPoint);
  const codesB = subjectCodes.slice(halfPoint);
  function subjectCompTableHtml(codes, tableLabel){
    if(!codes.length) return '';
    const classesInvolved = ALL_CLASS_ORDER.filter(ck2=> codes.some(su=>subjectStats[su].byClass[ck2]));
    return `<div class="panel">
      <h2>Subject comparison ${tableLabel}</h2>
      <div class="panel-sub">Each subject's Highest, Lowest, Average and Pass Rate side by side, one row per grade/class. Blank cells mean that subject isn't offered in that class.</div>
      <div class="table-wrap"><table>
        <thead>
          <tr><th class="sn-th" rowspan="2">SN</th><th class="left" rowspan="2">Grade / Class</th>
            ${codes.map(su=>`<th class="subj-group-th" colspan="4">${subjectStats[su].label}</th>`).join('')}
          </tr>
          <tr>${codes.map(()=>`<th>Highest</th><th>Lowest</th><th>Average</th><th>Pass Rate</th>`).join('')}</tr>
        </thead>
        <tbody>${classesInvolved.map((ck2,i)=>`<tr><td class="sn-cell">${i+1}</td><td class="left" style="font-weight:600;">${CLASS_LABEL[ck2].replace(/&mdash;/g,'-')}</td>
          ${codes.map(su=>{ const st = subjectStats[su].byClass[ck2];
            return st? `<td class="num">${st.high}%</td><td class="num">${st.low}%</td><td class="num">${st.avg}%</td><td class="num">${st.passRate}%</td>` : `<td></td><td></td><td></td><td></td>`;
          }).join('')}</tr>`).join('')}</tbody>
      </table></div>
    </div>`;
  }

  main.innerHTML = `
    <div class="page-head"><div><h1>Master Analysis</h1><div class="meta">Subject and overall analysis for all grades &middot; <b>${currentTermName()}</b></div></div>
      <div class="head-actions"><button class="btn line sm" id="printAnalysisBtn">Print analysis</button><button class="btn line sm" id="exportAnalysisBtn">Export CSV</button></div></div>
    <div class="stat-grid">
      <div class="stat-card"><div class="label">School average</div><div class="value">${schoolAvg!==null?schoolAvg+'<small>%</small>':'—'}</div></div>
      <div class="stat-card"><div class="label">Pupils graded</div><div class="value">${totalPass+totalFail}</div></div>
      <div class="stat-card"><div class="label">Pass rate</div><div class="value">${(totalPass+totalFail)? Calc.round1(totalPass/(totalPass+totalFail)*100)+'<small>%</small>':'—'}</div></div>
    </div>
    <div id="analysisPrintArea">
    <div class="panel" id="classByClassPanel">
      <h2>Class-by-class summary</h2>
      <div class="panel-sub">Average, pass/fail counts and rate per class for ${currentTermName()}. Pass mark and max score are taken from each class's grading group.</div>
      <div class="table-wrap"><table>
        <thead><tr><th class="sn-th">SN</th><th class="left">Class</th><th>Pupils</th><th>Average %</th><th>Top score</th><th>Passed</th><th>Failed</th><th>Pass rate</th></tr></thead>
        <tbody>${rows.map((r,i)=>`<tr><td class="sn-cell">${i+1}</td><td class="name-cell">${CLASS_LABEL[r.ck].replace(/&mdash;/g,'-')}</td>
          <td class="num">${r.count}</td><td class="num">${r.avg!==null?r.avg:'—'}</td><td class="num">${r.top!==null?r.top:'—'}</td>
          <td class="num">${r.pass}</td><td class="num">${r.fail}</td><td class="num">${r.passRate!==null?r.passRate+'%':'—'}</td></tr>`).join('')}
        <tr style="background:#F3E9D3;font-weight:700;"><td></td><td class="left">Overall</td><td class="num">${rows.reduce((a,r)=>a+r.count,0)}</td>
          <td class="num">${schoolAvg!==null?schoolAvg:'—'}</td><td></td><td class="num">${totalPass}</td><td class="num">${totalFail}</td>
          <td class="num">${(totalPass+totalFail)?Calc.round1(totalPass/(totalPass+totalFail)*100)+'%':'—'}</td></tr>
        </tbody>
      </table></div>
    </div>
    <div class="charts-row">
      <div class="panel"><h2>Average % by class</h2><div class="chart-box"><canvas id="chAnalysisAvg"></canvas></div></div>
      <div class="panel"><h2>School-wide grade distribution</h2><div class="chart-box"><canvas id="chAnalysisGrade"></canvas></div></div>
    </div>
    <div id="subjectCompPanels">
      ${subjectCompTableHtml(codesA, '(1 of 2)')}
      ${subjectCompTableHtml(codesB, '(2 of 2)')}
    </div>
    </div>
  `;
  new Chart(document.getElementById('chAnalysisAvg'), {
    type:'bar', data:{labels:gradedRows.map(r=>CLASS_LABEL[r.ck].replace(/&mdash;/g,'-')), datasets:[{data:gradedRows.map(r=>r.avg),
      backgroundColor: gradedRows.map(r=> r.avg>=80?'#3F6B4A': r.avg>=50?'#B9902E':'#9C3B3B'), borderRadius:6, maxBarThickness:30}]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true,max:100,grid:{color:'#EEE3D0'}}, x:{grid:{display:false},ticks:{font:{size:9.5}}}}}
  });
  const allBands = {}; gradedRows.forEach(r=> Object.entries(r.bandCounts).forEach(([k,v])=> allBands[k]=(allBands[k]||0)+v));
  const bandColors = {'A+':'#3F6B4A','A':'#5C8A66','B+':'#B9902E','B':'#D0AC5B','C+':'#C97B3B','C':'#B25C3A','D':'#9C3B3B'};
  const bandKeys = Object.keys(allBands);
  new Chart(document.getElementById('chAnalysisGrade'), {
    type:'doughnut', data:{labels:bandKeys, datasets:[{data:bandKeys.map(k=>allBands[k]), backgroundColor:bandKeys.map(k=>bandColors[k]||'#999'), borderWidth:2, borderColor:'#FFFDF8'}]},
    options:{responsive:true, maintainAspectRatio:false, cutout:'60%', plugins:{legend:{position:'bottom', labels:{boxWidth:10,font:{size:10.5}}}}}
  });
  document.getElementById('printAnalysisBtn').onclick = ()=>{
    // Chart.js draws to <canvas>, which doesn't carry its pixels through innerHTML —
    // swap each chart for a snapshot image so it actually shows up in print/PDF.
    // Page 1: charts. Page 2: Class-by-class summary (always starts a fresh page).
    // Page 3+: Subject comparison, split into two narrower tables.
    const chartsHtml = `<div class="charts-row">
        <div class="panel"><h2>Average % by class</h2><div class="chart-box"><img src="${document.getElementById('chAnalysisAvg').toDataURL('image/png')}" style="max-width:100%;"></div></div>
        <div class="panel"><h2>School-wide grade distribution</h2><div class="chart-box"><img src="${document.getElementById('chAnalysisGrade').toDataURL('image/png')}" style="max-width:100%;"></div></div>
      </div>`;
    const classByClassHtml = document.getElementById('classByClassPanel').outerHTML;
    const subjectCompHtml = document.getElementById('subjectCompPanels').innerHTML;
    const printHtml = `<div>${chartsHtml}</div>
      <div class="analysis-page-break">${classByClassHtml}</div>
      <div class="analysis-page-break">${subjectCompHtml}</div>`;
    Export.printSection(`<h1>Master Analysis</h1><div class="meta">${SETTINGS.schoolName} &mdash; ${currentTermName()}</div>${printHtml}`, 'Master Analysis', 'landscape');
  };
  document.getElementById('exportAnalysisBtn').onclick = ()=>{
    let csv = 'Class,Pupils,Average %,Top score,Passed,Failed,Pass rate\n';
    rows.forEach(r=> csv += `${CLASS_LABEL[r.ck].replace(/&mdash;/g,'-')},${r.count},${r.avg??''},${r.top??''},${r.pass},${r.fail},${r.passRate??''}\n`);
    const blob = new Blob([csv], {type:'text/csv'}); const a=document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `Master_Analysis_${currentTermName().replace(/\s+/g,'_')}.csv`; a.click();
  };
}
