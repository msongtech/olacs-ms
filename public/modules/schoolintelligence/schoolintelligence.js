function schoolIntelligenceConfig(){
  return SchoolIntelligenceAnalytics.normalizeConfig(SETTINGS && SETTINGS.intel);
}
async function gatherIntelligenceData(){
  const snapshot=await SchoolIntelligenceData.loadSnapshot();
  return SchoolIntelligenceRuntime.analyze(snapshot,schoolIntelligenceConfig());
}
function linearForecast(series){
  return SchoolIntelligenceAnalytics.linearForecast(series);
}
function buildRecommendations(data){
  return SchoolIntelligenceAnalytics.buildRecommendations(data,schoolIntelligenceConfig());
}
function buildHealthIndex(data){
  return SchoolIntelligenceAnalytics.buildHealthIndex(data,schoolIntelligenceConfig());
}
function healthBand(score){
  if(score===null) return {label:'No data', cls:'dash'};
  if(score>=80) return {label:'Excellent', cls:'A'};
  if(score>=65) return {label:'Good', cls:'Bplus'};
  if(score>=50) return {label:'Fair', cls:'B'};
  return {label:'Needs attention', cls:'dash'};
}

async function renderSchoolIntelligence(){
  siDestroyReportCharts();
  const main = document.getElementById('mainArea');
  main.innerHTML = `<div style="text-align:center;padding:50px;color:var(--ink-soft);">Crunching school-wide data&hellip;</div>`;
  const D = await gatherIntelligenceData();
  const recs = D.recommendations;
  const health = D.health;
  App.siTab = App.siTab || 'overview';
  if(App.siTab==='developer' && !(App.session && App.session.role==='Developer')) App.siTab='management';
  SETTINGS.intel = SETTINGS.intel || { typicalClassSize:40, attendanceTarget:90, ratioTarget:35, goals: [] };

  const TABS = [
    {k:'management', l:'Management Report'},
    {k:'overview', l:'Overview'}, {k:'enrollment', l:'Enrollment & Growth'}, {k:'academic', l:'Academic & Attendance'},
    {k:'hr', l:'Teachers'}, {k:'risk', l:'Risks & Benchmarking'}, {k:'goals', l:'Strategic Goals'}, {k:'brief', l:'Executive Brief & Ask'}
  ];
  if(App.session && App.session.role==='Developer') TABS.push({k:'developer',l:'Config'});

  main.innerHTML = `
    <div class="page-head"><div><h1>School Intelligence</h1><div class="meta">Analytics, forecasting &amp; decision support &middot; <b>${currentTermName()}</b></div></div>
      <div class="head-actions">
        <button class="btn line sm" id="siExportExcel">Export Excel</button>
        <button class="btn line sm" id="siExportPdf">Export PDF</button>
        <button class="btn line sm" id="siPrint">Print executive report</button>
      </div></div>
    <div class="empty-note">&#8505;&nbsp; Analytics run locally from stored enrollment, scores, attendance, fee ledgers and finance transactions. Forecasts are simple trend projections. Missing or incomplete records are identified in the report; attendance and scores are described as associations, not causes. Staff leave/turnover and room utilization are omitted because those data are not tracked here.</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px;">
      ${TABS.map(t=>`<button class="btn ${App.siTab===t.k?'gold':'line'} sm" data-sitab="${t.k}">${t.l}</button>`).join('')}
    </div>
    <div id="siTabBody"></div>
  `;
  document.getElementById('siExportExcel').onclick = ()=> exportIntelExcel(D, health, recs);
  document.getElementById('siExportPdf').onclick = ()=> exportIntelPdf(D, health, recs);
  document.getElementById('siPrint').onclick = ()=> printIntelReport(D, health, recs);
  document.querySelectorAll('[data-sitab]').forEach(btn=> btn.onclick = ()=>{ App.siTab = btn.dataset.sitab; renderSchoolIntelligence(); });

  const body = document.getElementById('siTabBody');
  if(App.siTab==='management') renderSiManagementReport(body,D,recs);
  else if(App.siTab==='developer') renderSiDeveloper(body);
  else if(App.siTab==='overview') renderSiOverview(body, D, health, recs);
  else if(App.siTab==='enrollment') renderSiEnrollment(body, D);
  else if(App.siTab==='academic') renderSiAcademic(body, D);
  else if(App.siTab==='hr') renderSiHr(body, D);
  else if(App.siTab==='risk') renderSiRisk(body, D, recs);
  else if(App.siTab==='goals') renderSiGoals(body, D);
  else if(App.siTab==='brief') renderSiBrief(body, D, health);
}

function kpiCard(label, value, sub){
  return `<div class="stat-card"><div class="label">${label}</div><div class="value">${value}</div>${sub?`<div class="panel-sub" style="margin-top:2px;">${sub}</div>`:''}</div>`;
}
function notTrackedCard(label){
  return `<div class="stat-card" style="opacity:.55;"><div class="label">${label}</div><div class="value" style="font-size:13px;">Not yet tracked</div></div>`;
}

function siDisplayClass(ck){
  return String(CLASS_LABEL[ck] || ck || '').replace(/&mdash;/g,'-');
}
function examEscapeText(value){ return examEsc(String(value ?? '')); }
function examEscapeAttr(value){ return examEsc(String(value ?? '')); }
function siDestroyReportCharts(){
  (App.siReportCharts || []).forEach(chart=>{ try{ chart.destroy(); }catch(e){} });
  App.siReportCharts=[];
}
function siNewReportChart(canvas,config){
  const chart=new Chart(canvas,config);
  App.siReportCharts.push(chart);
  return chart;
}
function siMoney(value){
  if(typeof value!=='number' || !Number.isFinite(value)) return '—';
  return typeof financeCurrency==='function' ? financeCurrency(value) : value.toLocaleString();
}
function siRecentTermChange(series,key,suffix){
  if(!series || series.length<2) return 'Change unavailable: fewer than two recorded terms.';
  const before=series[series.length-2][key], after=series[series.length-1][key];
  if(typeof before!=='number' || typeof after!=='number') return 'Change unavailable: incomplete records.';
  const delta=Math.round((after-before)*10)/10;
  return `${delta>0?'+':''}${delta}${suffix} since ${series[series.length-2].term}`;
}
function renderSiManagementReport(body,D,recs){
  siDestroyReportCharts();
  const terms=D.termSeries || [];
  const latest=terms[terms.length-1] || {};
  const subjectOptions=Object.values(D.subjectTrends || {}).filter(subject=>subject.points.some(point=>point.avg!==null));
  if(!subjectOptions.some(subject=>subject.code===App.siManagementSubject)) App.siManagementSubject=subjectOptions[0] ? subjectOptions[0].code : '';
  const selectedSubject=subjectOptions.find(subject=>subject.code===App.siManagementSubject);
  const averageAttendance=latest.attRate;
  const currentFinance=D.finance || {};
  const warnings=(D.dataQuality && D.dataQuality.warnings) || [];
  const recommendations=(recs || []).map(rec=>`
    <article class="si-recommendation">
      <div class="si-rec-head"><span class="badge grade-${rec.level==='High'?'dash':rec.level==='Medium'?'Bplus':'A'}">${examEsc(rec.level)}</span><b>${examEsc(rec.area || 'Management action')}</b></div>
      <p><strong>Finding:</strong> ${examEsc(rec.evidence || rec.text || '')}</p>
      <p><strong>Suggested action:</strong> ${examEsc(rec.action || '')}</p>
    </article>`).join('');
  body.innerHTML=`
    <div class="empty-note si-report-note">Read-only management report generated from records stored in this school system. ${examEscapeText(D.runtime ? D.runtime.message : 'Local deterministic analysis is active.')} Hover over a chart for values, use legends to compare series, and choose a subject to inspect its term trend. Unrecorded data is excluded from rates.</div>
    <div class="stat-grid">
      ${kpiCard('Current Enrollment',D.totalPupils,siRecentTermChange(terms,'pupils',' pupils'))}
      ${kpiCard('Male / Female / Unspecified',`${D.totalMale} / ${D.totalFemale} / ${Math.max(0,D.totalPupils-D.totalMale-D.totalFemale)}`,'Gender distribution from pupil profiles')}
      ${kpiCard('Pupil–Active Teacher Ratio',D.pupilTeacherRatio!==null?`${D.pupilTeacherRatio}:1`:'—',`${D.teacherAllocation.activeTeacherCount} active staff records`)}
      ${kpiCard('School Pass Rate',D.schoolPassRate!==null?`${D.schoolPassRate}%`:'—',siRecentTermChange(terms,'passRate',' percentage points'))}
      ${kpiCard('Attendance Rate',averageAttendance!==null?`${averageAttendance}%`:'—',`${latest.attendanceMarkCount||0} marked pupil-days`)}
      ${kpiCard('Fee Collection',currentFinance.feeCollectionRate!==null?`${currentFinance.feeCollectionRate}%`:'Not available',currentFinance.feeOutstanding!==null?`${siMoney(currentFinance.feeOutstanding)} outstanding`:'Fee setup not found')}
    </div>
    ${warnings.length?`<div class="panel si-data-quality"><h2>Data coverage and limitations</h2><ul>${warnings.map(w=>`<li>${examEscapeText(w)}</li>`).join('')}</ul></div>`:''}
    <div class="charts-row">
      <div class="panel"><h2>Enrollment and gender by term</h2><div class="chart-box"><canvas id="chSiReportEnrollment"></canvas></div><h3>Gender share</h3><div class="chart-box si-short-chart"><canvas id="chSiReportGenderMix"></canvas></div></div>
      <div class="panel"><h2>Fee collection and finance logs</h2><div class="chart-box"><canvas id="chSiReportFinance"></canvas></div>${currentFinance.feeCollectionRate===null?`<div class="panel-sub">Current-term collection rate unavailable: ${currentFinance.feeConfiguredClasses?'no positive billed charges are recorded.':'no fee structure is configured.'}</div>`:''}</div>
    </div>
    <div class="charts-row">
      <div class="panel">
        <div class="si-chart-heading"><div><h2>Subject performance trend</h2><div class="panel-sub">Only pupils with a recorded score for the subject contribute to each point.</div></div>
          <label class="si-chart-filter">Subject <select id="siReportSubject">${subjectOptions.map(subject=>`<option value="${examEscapeAttr(subject.code)}" ${subject.code===App.siManagementSubject?'selected':''}>${examEscapeText(subject.label)}</option>`).join('')}</select></label>
        </div>
        ${subjectOptions.length?'<div class="chart-box"><canvas id="chSiReportSubject"></canvas></div><h3>Selected subject by class</h3><div class="chart-box"><canvas id="chSiReportSubjectClass"></canvas></div>':'<div class="empty-note">No valid subject scores are available for a term comparison.</div>'}
      </div>
      <div class="panel"><h2>Attendance and academic results</h2><div class="panel-sub">The term line shows recorded attendance; the scatter compares pupils with enough marked attendance and a valid overall score. This is descriptive association only.</div>
        <div class="chart-box si-short-chart"><canvas id="chSiReportAttendanceTrend"></canvas></div>
        ${D.attendanceAcademicRelationship.sufficient?'<div class="chart-box"><canvas id="chSiReportCorrelation"></canvas></div>':`<div class="empty-note">${examEscapeText(D.attendanceAcademicRelationship.interpretation)}</div>`}
      </div>
    </div>
    <div class="charts-row">
      <div class="panel"><h2>Class size and planning capacity</h2><div class="panel-sub">Capacity line uses the editable planning benchmark; it is not a legal limit.</div><div class="chart-box"><canvas id="chSiReportResources"></canvas></div></div>
      <div class="panel"><h2>School health indicators</h2><div class="panel-sub">${examEscapeText(D.health.description)}</div><div class="chart-box"><canvas id="chSiReportHealth"></canvas></div></div>
    </div>
    <div class="panel si-recommendations"><h2>Management findings and recommended actions</h2>
      <div class="panel-sub">Each item references a measured value and suggests a review step. Correlations do not establish causes.</div>
      ${recommendations || '<div class="empty-note">No supported recommendations can be generated from the available records.</div>'}
    </div>
  `;
  if(typeof Chart==='undefined') return;
  const chartOptions={responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom'},tooltip:{mode:'index',intersect:false}},interaction:{mode:'nearest',intersect:false}};
  siNewReportChart(document.getElementById('chSiReportEnrollment'),{
    type:'bar',data:{labels:terms.map(term=>term.term),datasets:[
      {label:'Male pupils',data:terms.map(term=>term.male),backgroundColor:'#4A6FA5',stack:'gender'},
      {label:'Female pupils',data:terms.map(term=>term.female),backgroundColor:'#B9527A',stack:'gender'},
      {label:'Unspecified',data:terms.map(term=>term.unspecifiedGender),backgroundColor:'#C9BBAA',stack:'gender'}
    ]},options:Object.assign({},chartOptions,{scales:{x:{stacked:true},y:{stacked:true,beginAtZero:true}}})
  });
  siNewReportChart(document.getElementById('chSiReportGenderMix'),{
    type:'line',data:{labels:terms.map(term=>term.term),datasets:[
      {label:'Male share %',data:terms.map(term=>term.maleSharePct),borderColor:'#4A6FA5',spanGaps:true,tension:.25},
      {label:'Female share %',data:terms.map(term=>term.femaleSharePct),borderColor:'#B9527A',spanGaps:true,tension:.25}
    ]},options:Object.assign({},chartOptions,{scales:{y:{beginAtZero:true,max:100,title:{display:true,text:'Share of all pupils %'}},x:{}}})
  });
  siNewReportChart(document.getElementById('chSiReportFinance'),{
    type:'bar',data:{labels:terms.map(term=>term.term),datasets:[
      {label:'Configured fee charges',data:terms.map(term=>term.feeDue),backgroundColor:'#6E1F2B'},
      {label:'Fees collected',data:terms.map(term=>term.feeCollected),backgroundColor:'#3F6B4A'},
      {label:'Outstanding fees',data:terms.map(term=>term.feeOutstanding),backgroundColor:'#B9902E'},
      {label:'Other income',data:terms.map(term=>term.otherIncome),type:'line',borderColor:'#4A6FA5',backgroundColor:'#4A6FA5',spanGaps:true},
      {label:'Recorded expenses',data:terms.map(term=>term.expenditure),type:'line',borderColor:'#9C3B3B',backgroundColor:'#9C3B3B',spanGaps:true},
      {label:'Payroll gross',data:terms.map(term=>term.payrollCost),type:'line',borderColor:'#8960A8',backgroundColor:'#8960A8',spanGaps:true},
      {label:'Unpaid supplier invoices',data:terms.map(term=>term.supplierPayables),type:'line',borderColor:'#C56B3B',backgroundColor:'#C56B3B',spanGaps:true},
      {label:'Budget for logged categories',data:terms.map(term=>term.budgetTotal),type:'line',borderColor:'#9AA6B7',backgroundColor:'#9AA6B7',borderDash:[5,4],spanGaps:true},
      {label:'Actual spend in budgeted categories',data:terms.map(term=>term.budgetActual),type:'line',borderColor:'#202B3D',backgroundColor:'#202B3D',spanGaps:true},
      {label:'Fee collection rate %',data:terms.map(term=>term.feeCollectionRate),type:'line',yAxisID:'rate',borderColor:'#202B3D',backgroundColor:'#202B3D',spanGaps:true}
    ]},options:Object.assign({},chartOptions,{scales:{x:{},y:{beginAtZero:true,ticks:{callback:value=>typeof financeCurrency==='function'?financeCurrency(value):value}},rate:{position:'right',beginAtZero:true,max:100,grid:{drawOnChartArea:false},ticks:{callback:value=>`${value}%`}}}})
  });
  siNewReportChart(document.getElementById('chSiReportAttendanceTrend'),{
    type:'line',data:{labels:terms.map(term=>term.term),datasets:[
      {label:'Attendance rate %',data:terms.map(term=>term.attRate),borderColor:'#4A6FA5',backgroundColor:'rgba(74,111,165,.12)',fill:true,tension:.25,spanGaps:true},
      {label:'Pass rate %',data:terms.map(term=>term.passRate),borderColor:'#3F6B4A',tension:.25,spanGaps:true}
    ]},options:Object.assign({},chartOptions,{scales:{y:{beginAtZero:true,max:100},x:{}}})
  });
  if(selectedSubject){
    const points=selectedSubject.points;
    siNewReportChart(document.getElementById('chSiReportSubject'),{
      type:'line',data:{labels:points.map(point=>point.term),datasets:[{label:`${selectedSubject.label} average %`,data:points.map(point=>point.avg),borderColor:'#6E1F2B',backgroundColor:'rgba(110,31,43,.12)',fill:true,tension:.25,spanGaps:true,pointRadius:5}]},
      options:Object.assign({},chartOptions,{scales:{y:{beginAtZero:true,max:100},x:{}}})
    });
    const classValues=D.subjectByClass[selectedSubject.code] || {};
    const classKeys=Object.keys(classValues);
    siNewReportChart(document.getElementById('chSiReportSubjectClass'),{
      type:'bar',data:{labels:classKeys.map(siDisplayClass),datasets:[{label:`${selectedSubject.label} average %`,data:classKeys.map(key=>{
        const values=classValues[key] || [];
        return values.length ? Math.round(values.reduce((total,value)=>total+value,0)/values.length*10)/10 : null;
      }),backgroundColor:'#3D6C86'}]},
      options:Object.assign({},chartOptions,{scales:{y:{beginAtZero:true,max:100},x:{ticks:{maxRotation:45,minRotation:0}}}})
    });
  }
  if(D.attendanceAcademicRelationship.sufficient){
    siNewReportChart(document.getElementById('chSiReportCorrelation'),{
      type:'scatter',data:{datasets:[{label:`Pupils (r=${D.attendanceAcademicRelationship.correlation}, n=${D.attendanceAcademicRelationship.sampleSize})`,data:D.attendanceAcademicRelationship.pairs,borderColor:'#4A6FA5',backgroundColor:'rgba(74,111,165,.65)',pointRadius:5}]},
      options:Object.assign({},chartOptions,{scales:{x:{title:{display:true,text:'Attendance rate %'},min:0,max:100},y:{title:{display:true,text:'Overall score %'},min:0,max:100}},plugins:Object.assign({},chartOptions.plugins,{tooltip:{callbacks:{label:context=>`${context.raw.classKey}: attendance ${context.raw.x}%, score ${context.raw.y}%`}}})})
    });
  }
  const resourceLabels=D.byClass.map(row=>siDisplayClass(row.ck));
  siNewReportChart(document.getElementById('chSiReportResources'),{
    type:'bar',data:{labels:resourceLabels,datasets:[
      {label:'Pupils enrolled',data:D.byClass.map(row=>row.count),backgroundColor:'#B9902E'},
      {label:`Configured capacity (${D.config.typicalClassSize})`,data:D.byClass.map(()=>D.config.typicalClassSize),type:'line',borderColor:'#9C3B3B',pointRadius:0}
    ]},options:Object.assign({},chartOptions,{scales:{y:{beginAtZero:true},x:{ticks:{maxRotation:45,minRotation:0}}}})
  });
  siNewReportChart(document.getElementById('chSiReportHealth'),{
    type:'bar',data:{labels:D.health.categories.map(category=>category.label),datasets:[{label:'Index score / 100',data:D.health.categories.map(category=>category.score),backgroundColor:'#3D6C86'}]},
    options:Object.assign({},chartOptions,{indexAxis:'y',scales:{x:{beginAtZero:true,max:100},y:{}}})
  });
  const subjectSelect=document.getElementById('siReportSubject');
  if(subjectSelect) subjectSelect.onchange=()=>{ App.siManagementSubject=subjectSelect.value; renderSiManagementReport(body,D,recs); };
}

function renderSiDeveloper(body){
  if(!App.session || App.session.role!=='Developer'){
    body.innerHTML='<div class="empty-note">The Developer configuration is restricted to the Developer role.</div>';
    return;
  }
  const config=schoolIntelligenceConfig();
  const analysisAreas=[['academic','Academic performance and subject trends'],['attendance','Attendance patterns and comparison'],['enrollment','Enrollment and gender trends'],['staffing','Staffing and class resource indicators'],['finance','Fee collection and finance log indicators']];
  body.innerHTML=`
    <div class="panel"><h2>School Intelligence configuration</h2>
      <div class="panel-sub">These validated settings tune the local analytics rules. Extending the calculation logic belongs in the standalone analytics service; the report and data access remain separate. No arbitrary code or secret keys are accepted here.</div>
      <div class="si-config-grid">
        <label>Planning class capacity<input id="siTypicalSize" type="number" min="5" max="200" value="${config.typicalClassSize}"><small>Used for class size flags and resource charts.</small></label>
        <label>Attendance target (%)<input id="siAttendanceTarget" type="number" min="1" max="100" step="0.1" value="${config.attendanceTarget}"></label>
        <label>Pupil-to-teacher planning target<input id="siRatioTarget" type="number" min="1" max="200" value="${config.ratioTarget}"></label>
        <label>Fee collection target (%)<input id="siFeeTarget" type="number" min="1" max="100" step="0.1" value="${config.feeCollectionTarget}"></label>
        <label>Subject trend change threshold (points)<input id="siSubjectThreshold" type="number" min="1" max="50" step="0.1" value="${config.subjectTrendPoints}"></label>
        <label>School pass-rate change threshold (points)<input id="siPassRateThreshold" type="number" min="1" max="50" step="0.1" value="${config.passRateTrendPoints}"></label>
        <label>Attendance trend change threshold (points)<input id="siAttendanceTrendThreshold" type="number" min="1" max="50" step="0.1" value="${config.attendanceTrendPoints}"></label>
        <label>Gender-share change threshold (points)<input id="siGenderThreshold" type="number" min="1" max="50" step="0.1" value="${config.genderShareChangePoints}"></label>
        <label>Enrollment change threshold (%)<input id="siEnrollmentThreshold" type="number" min="1" max="100" step="0.1" value="${config.termChangePercent}"></label>
        <label>Expense increase threshold (%)<input id="siExpenseThreshold" type="number" min="1" max="100" step="0.1" value="${config.financeExpenseChangePercent}"></label>
        <label>Minimum association strength (r)<input id="siAssociationThreshold" type="number" min="0.1" max="0.9" step="0.1" value="${config.associationStrength}"></label>
        <label>Class pass-rate alert threshold (%)<input id="siClassPassThreshold" type="number" min="1" max="100" step="0.1" value="${config.classPassRateAlert}"></label>
        <label>Minimum attendance marks per pupil<input id="siAttendanceMinimum" type="number" min="1" max="60" value="${config.minimumAttendanceMarks}"></label>
        <label>Minimum pupil sample for association<input id="siCorrelationMinimum" type="number" min="3" max="500" value="${config.minimumCorrelationSample}"></label>
      </div>
      <h3>Enabled recommendation areas</h3><div class="panel-sub">Charts continue to show measured values; these switches control which recommendation rules run.</div>
      <div class="si-config-checks">${analysisAreas.map(([key,label])=>`<label><input type="checkbox" data-si-insight="${key}" ${config.enabledInsights[key]?'checked':''}> ${label}</label>`).join('')}</div>
      <div class="si-config-grid si-cloud-config">
        <label>Future callable name<input id="siCloudName" value="${examEscapeAttr(config.cloud.functionName)}" maxlength="64"><small>Configuration only; the current report does not send records to a cloud function.</small></label>
        <label class="si-check-label"><input type="checkbox" id="siCloudPrepared" ${config.cloud.prepared?'checked':''}> Mark callable as prepared for a future deployment</label>
      </div>
      <div class="modal-actions"><button class="btn sm" id="siSaveConfig">Save analytics configuration</button></div>
      <div id="siConfigStatus" class="panel-sub" aria-live="polite"></div>
    </div>
    <div class="panel"><h2>Processing architecture</h2>
      <div class="si-architecture"><div><b>Local records</b><span>Enrollment, score records, attendance, fee ledgers and finance transactions</span></div><i>&rarr;</i><div><b>Data adapter</b><span>school-intelligence-data.js normalizes stored records</span></div><i>&rarr;</i><div><b>Analytics engine</b><span>school-intelligence-analytics.js computes trends and recommendations locally</span></div><i>&rarr;</i><div><b>Report presentation</b><span>Read-only charts and management findings</span></div></div>
      <div class="panel-sub">Cloud expansion can be added behind a separate provider adapter after an active callable contract is deployed. The Spark implementation has no cloud dependency.</div>
    </div>
  `;
  document.getElementById('siSaveConfig').onclick=async()=>{
    if(!App.session || App.session.role!=='Developer') return;
    const enabledInsights={};
    document.querySelectorAll('[data-si-insight]').forEach(input=>enabledInsights[input.dataset.siInsight]=input.checked);
    const candidate={
      selectedPlan:config.selectedPlan,
      typicalClassSize:document.getElementById('siTypicalSize').value,
      attendanceTarget:document.getElementById('siAttendanceTarget').value,
      ratioTarget:document.getElementById('siRatioTarget').value,
      feeCollectionTarget:document.getElementById('siFeeTarget').value,
      subjectTrendPoints:document.getElementById('siSubjectThreshold').value,
      passRateTrendPoints:document.getElementById('siPassRateThreshold').value,
      attendanceTrendPoints:document.getElementById('siAttendanceTrendThreshold').value,
      genderShareChangePoints:document.getElementById('siGenderThreshold').value,
      termChangePercent:document.getElementById('siEnrollmentThreshold').value,
      financeExpenseChangePercent:document.getElementById('siExpenseThreshold').value,
      associationStrength:document.getElementById('siAssociationThreshold').value,
      classPassRateAlert:document.getElementById('siClassPassThreshold').value,
      minimumAttendanceMarks:document.getElementById('siAttendanceMinimum').value,
      minimumCorrelationSample:document.getElementById('siCorrelationMinimum').value,
      enabledInsights,
      cloud:{functionName:document.getElementById('siCloudName').value.trim(),prepared:document.getElementById('siCloudPrepared').checked}
    };
    if(!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(candidate.cloud.functionName)){
      document.getElementById('siConfigStatus').textContent='Callable name must start with a letter and contain only letters, digits, underscores or hyphens.';
      return;
    }
    SETTINGS.intel=Object.assign({},SETTINGS.intel||{},SchoolIntelligenceAnalytics.normalizeConfig(candidate));
    await DB.set('settings',SETTINGS);
    await logAction('Updated School Intelligence analytics configuration');
    document.getElementById('siConfigStatus').textContent='Configuration saved. All supported analytics continue to run locally.';
  };
}

function renderSiOverview(body, D, health, recs){
  const band = healthBand(health.overall);
  body.innerHTML = `
    <div class="stat-grid">
      ${kpiCard('Total Enrollment', D.totalPupils)}
      ${kpiCard('Pass Rate', D.schoolPassRate!==null? D.schoolPassRate+'%':'—')}
      ${kpiCard('School Average', D.schoolAvg!==null? D.schoolAvg+'%':'—')}
      ${kpiCard('Teachers', D.teachers.length)}
      ${kpiCard('Pupil–Teacher Ratio', D.pupilTeacherRatio!==null? D.pupilTeacherRatio+':1':'—')}
      ${kpiCard('Classes', CLASS_ORDER.length)}
      ${kpiCard('Gender Split', D.totalPupils? Calc.round1(D.totalMale/D.totalPupils*100)+'% M / '+Calc.round1(D.totalFemale/D.totalPupils*100)+'% F' : '—')}
      ${notTrackedCard('Fee Collection Rate')}
      ${notTrackedCard('Revenue / Expenditure')}
      ${notTrackedCard('Staff Turnover')}
      ${notTrackedCard('Classroom Utilization')}
      ${notTrackedCard('Parent Engagement Score')}
    </div>
    <div class="panel">
      <h2>School Health Index</h2>
      <div class="panel-sub">Weighted composite from the categories this system can measure (others are excluded, not faked, and weights are renormalised).</div>
      <div style="display:flex;align-items:center;gap:24px;flex-wrap:wrap;">
        <div style="text-align:center;">
          <div style="font-size:40px;font-weight:700;color:var(--maroon-deep);">${health.overall!==null?health.overall:'—'}<span style="font-size:16px;">/100</span></div>
          <span class="badge grade-${band.cls}">${band.label}</span>
        </div>
        <div style="flex:1;min-width:220px;display:flex;flex-direction:column;gap:8px;">
          ${health.categories.map(c=>`<div>
            <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:2px;"><span>${c.label}</span><span>${Calc.round1(c.score)}%</span></div>
            <div style="background:var(--line);border-radius:6px;height:8px;overflow:hidden;"><div style="width:${Math.max(0,Math.min(100,c.score))}%;background:var(--gold);height:100%;"></div></div>
          </div>`).join('') || '<div class="empty-note">Not enough data yet to compute a health score.</div>'}
        </div>
      </div>
    </div>
    <div class="panel">
      <h2>Alerts &amp; Recommendations</h2>
      <div class="panel-sub">Automatically generated from the configured planning thresholds in the Developer tab. These thresholds are internal planning settings, not statutory benchmarks.</div>
      ${recs.map(r=>`<div class="empty-note" style="background:${r.level==='High'?'#FBE7E7':r.level==='Medium'?'#FFF6E5':'#EEF3EC'};margin-bottom:8px;">
        <span class="badge grade-${r.level==='High'?'dash':r.level==='Medium'?'Bplus':'A'}" style="margin-right:8px;">${r.level}</span>${r.text}
      </div>`).join('')}
    </div>
  `;
}

function renderSiEnrollment(body, D){
  body.innerHTML = `
    <div class="stat-grid">
      ${kpiCard('Total Enrollment', D.totalPupils)}
      ${kpiCard('Male', D.totalMale)}
      ${kpiCard('Female', D.totalFemale)}
      ${kpiCard('Average Age', D.ageList.length? Calc.round1(D.ageList.reduce((a,b)=>a+b,0)/D.ageList.length)+' yrs':'—')}
    </div>
    <div class="charts-row">
      <div class="panel"><h2>Enrollment by grade</h2><div class="chart-box"><canvas id="chSiGrade"></canvas></div></div>
      <div class="panel"><h2>Gender distribution</h2><div class="chart-box"><canvas id="chSiGender"></canvas></div></div>
    </div>
    <div class="charts-row">
      <div class="panel"><h2>Enrollment trend (recorded terms)</h2><div class="panel-sub">Last ${D.termSeries.length} recorded term(s). "5/10-year growth" isn't shown because this system only tracks terms, not calendar years.</div><div class="chart-box"><canvas id="chSiEnrollTrend"></canvas></div></div>
      <div class="panel"><h2>Age distribution</h2><div class="chart-box"><canvas id="chSiAge"></canvas></div></div>
    </div>
    <div class="panel">
      <h2>Enrollment forecast &mdash; next term</h2>
      <div class="panel-sub">Simple linear trend projection from recorded terms, with a statistical variance band (not a trained ML model).</div>
      ${(()=>{ const f = linearForecast(D.termSeries.map(t=>t.pupils));
        if(!f) return `<div class="empty-note">Need at least 2 recorded terms to project a trend.</div>`;
        return `<div class="stat-grid"><div class="stat-card"><div class="label">Projected next term</div><div class="value">${f.predicted}</div></div>
          <div class="stat-card"><div class="label">Likely range</div><div class="value" style="font-size:16px;">${f.low} &ndash; ${f.high}</div></div>
          <div class="stat-card"><div class="label">Trend</div><div class="value" style="font-size:16px;">${f.slope>0?'Growing':f.slope<0?'Declining':'Flat'}</div></div></div>`;
      })()}
    </div>
  `;
  new Chart(document.getElementById('chSiGrade'), {
    type:'bar', data:{labels:D.byClass.map(r=>CLASS_LABEL[r.ck].replace(/&mdash;/g,'-')), datasets:[{data:D.byClass.map(r=>r.count), backgroundColor:'#B9902E', borderRadius:6}]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true,grid:{color:'#EEE3D0'}}, x:{grid:{display:false},ticks:{font:{size:9}}}}}
  });
  new Chart(document.getElementById('chSiGender'), {
    type:'doughnut', data:{labels:['Male','Female'], datasets:[{data:[D.totalMale,D.totalFemale], backgroundColor:['#4A6FA5','#B9527A'], borderWidth:2, borderColor:'#FFFDF8'}]},
    options:{responsive:true, maintainAspectRatio:false, cutout:'60%', plugins:{legend:{position:'bottom'}}}
  });
  new Chart(document.getElementById('chSiEnrollTrend'), {
    type:'line', data:{labels:D.termSeries.map(t=>t.term), datasets:[{label:'Pupils', data:D.termSeries.map(t=>t.pupils), borderColor:'#6E1F2B', backgroundColor:'rgba(110,31,43,.12)', tension:.3, fill:true, pointRadius:4}]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true,grid:{color:'#EEE3D0'}}, x:{grid:{display:false}}}}
  });
  const ageBuckets = {}; D.ageList.forEach(a=>{ const b = a<6?'<6':a<=12?'6-12':a<=15?'13-15':'16+'; ageBuckets[b]=(ageBuckets[b]||0)+1; });
  new Chart(document.getElementById('chSiAge'), {
    type:'bar', data:{labels:Object.keys(ageBuckets), datasets:[{data:Object.values(ageBuckets), backgroundColor:'#3F6B4A', borderRadius:6}]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true,grid:{color:'#EEE3D0'}}, x:{grid:{display:false}}}}
  });
}

function renderSiAcademic(body, D){
  const subjEntries = Object.entries(D.subjectAvg).map(([code,v])=>({label:v.label, avg: Calc.round1(v.vals.reduce((a,b)=>a+b,0)/v.vals.length)})).sort((a,b)=>b.avg-a.avg);
  body.innerHTML = `
    <div class="charts-row">
      <div class="panel"><h2>Pass rate by class</h2><div class="chart-box"><canvas id="chSiPass"></canvas></div></div>
      <div class="panel"><h2>Attendance rate by class</h2><div class="chart-box"><canvas id="chSiAtt"></canvas></div></div>
    </div>
    <div class="panel"><h2>Subject performance (school-wide average)</h2><div class="panel-sub">Ranked highest to lowest. Bottom subjects are strong candidates for intervention.</div><div class="chart-box" style="height:${Math.max(220, subjEntries.length*26)}px;"><canvas id="chSiSubj"></canvas></div></div>
    <div class="panel">
      <h2>Pass rate &amp; attendance trend (recorded terms)</h2>
      <div class="chart-box"><canvas id="chSiTrendCombo"></canvas></div>
    </div>
  `;
  new Chart(document.getElementById('chSiPass'), {
    type:'bar', data:{labels:D.byClass.map(r=>CLASS_LABEL[r.ck].replace(/&mdash;/g,'-')), datasets:[{data:D.byClass.map(r=>r.passRate), backgroundColor: D.byClass.map(r=> r.passRate>=80?'#3F6B4A':r.passRate>=50?'#B9902E':'#9C3B3B'), borderRadius:6}]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true,max:100,grid:{color:'#EEE3D0'}}, x:{grid:{display:false},ticks:{font:{size:9}}}}}
  });
  new Chart(document.getElementById('chSiAtt'), {
    type:'bar', data:{labels:D.byClass.map(r=>CLASS_LABEL[r.ck].replace(/&mdash;/g,'-')), datasets:[{data:D.byClass.map(r=>r.attRate), backgroundColor:'#4A6FA5', borderRadius:6}]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true,max:100,grid:{color:'#EEE3D0'}}, x:{grid:{display:false},ticks:{font:{size:9}}}}}
  });
  new Chart(document.getElementById('chSiSubj'), {
    type:'bar', data:{labels:subjEntries.map(s=>s.label), datasets:[{data:subjEntries.map(s=>s.avg), backgroundColor: subjEntries.map(s=>s.avg>=70?'#3F6B4A':s.avg>=50?'#B9902E':'#9C3B3B'), borderRadius:6}]},
    options:{indexAxis:'y', responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{x:{beginAtZero:true,max:100,grid:{color:'#EEE3D0'}}, y:{grid:{display:false}}}}
  });
  new Chart(document.getElementById('chSiTrendCombo'), {
    type:'line', data:{labels:D.termSeries.map(t=>t.term), datasets:[
      {label:'Pass rate %', data:D.termSeries.map(t=>t.passRate), borderColor:'#3F6B4A', tension:.3, spanGaps:true, pointRadius:4},
      {label:'Attendance %', data:D.termSeries.map(t=>t.attRate), borderColor:'#4A6FA5', tension:.3, spanGaps:true, pointRadius:4}
    ]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{position:'bottom'}}, scales:{y:{beginAtZero:true,max:100,grid:{color:'#EEE3D0'}}, x:{grid:{display:false}}}}
  });
}

function renderSiHr(body, D){
  const qualCounts = {};
  D.teachers.forEach(t=> (t.qualifications||[]).forEach(q=>{ qualCounts[q.type] = (qualCounts[q.type]||0)+1; }));
  body.innerHTML = `
    <div class="stat-grid">
      ${kpiCard('Teachers', D.teachers.length)}
      ${kpiCard('Pupil–Teacher Ratio', D.pupilTeacherRatio!==null? D.pupilTeacherRatio+':1':'—')}
      ${kpiCard('Active', D.teachers.filter(t=>t.status==='Active'||!t.status).length)}
      ${kpiCard('On Leave / Former', D.teachers.filter(t=>t.status==='On Leave'||t.status==='Former').length)}
    </div>
    <div class="charts-row">
      <div class="panel"><h2>Teacher qualifications</h2><div class="chart-box"><canvas id="chSiQual"></canvas></div></div>
      <div class="panel"><h2>Gender distribution</h2><div class="chart-box"><canvas id="chSiTeachGender"></canvas></div></div>
    </div>
    <div class="empty-note">&#8505;&nbsp; Staff attendance, leave statistics and turnover aren't shown here — this system doesn't yet track staff leave/attendance records separately from the class attendance register.</div>
  `;
  new Chart(document.getElementById('chSiQual'), {
    type:'bar', data:{labels:Object.keys(qualCounts), datasets:[{data:Object.values(qualCounts), backgroundColor:'#B9902E', borderRadius:6}]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true,grid:{color:'#EEE3D0'}}, x:{grid:{display:false}}}}
  });
  const tg = {M:0,F:0,'?':0}; D.teachers.forEach(t=> tg[t.gender==='M'||t.gender==='F'?t.gender:'?']++);
  new Chart(document.getElementById('chSiTeachGender'), {
    type:'doughnut', data:{labels:['Male','Female','Unspecified'], datasets:[{data:[tg.M,tg.F,tg['?']], backgroundColor:['#4A6FA5','#B9527A','#C9BBAA'], borderWidth:2, borderColor:'#FFFDF8'}]},
    options:{responsive:true, maintainAspectRatio:false, cutout:'60%', plugins:{legend:{position:'bottom'}}}
  });
}

function renderSiRisk(body, D, recs){
  const last = D.termSeries[D.termSeries.length-1], prev = D.termSeries[D.termSeries.length-2];
  body.innerHTML = `
    <div class="panel">
      <h2>Term-over-term benchmark</h2>
      <div class="panel-sub">This term vs the previous recorded term.</div>
      ${prev? `<div class="table-wrap"><table><thead><tr><th class="left">Metric</th><th>${prev.term}</th><th>${last.term}</th><th>Change</th></tr></thead>
        <tbody>
          <tr><td class="left">Enrollment</td><td class="num">${prev.pupils}</td><td class="num">${last.pupils}</td><td class="num">${last.pupils-prev.pupils>=0?'+':''}${last.pupils-prev.pupils}</td></tr>
          <tr><td class="left">Pass rate</td><td class="num">${prev.passRate??'—'}${prev.passRate!==null?'%':''}</td><td class="num">${last.passRate??'—'}${last.passRate!==null?'%':''}</td><td class="num">${(prev.passRate!==null&&last.passRate!==null)? Calc.round1(last.passRate-prev.passRate)+'%':'—'}</td></tr>
          <tr><td class="left">Attendance rate</td><td class="num">${prev.attRate??'—'}${prev.attRate!==null?'%':''}</td><td class="num">${last.attRate??'—'}${last.attRate!==null?'%':''}</td><td class="num">${(prev.attRate!==null&&last.attRate!==null)? Calc.round1(last.attRate-prev.attRate)+'%':'—'}</td></tr>
        </tbody></table></div>` : `<div class="empty-note">Need at least 2 recorded terms to benchmark. Multi-school benchmarking isn't available since this system manages a single school.</div>`}
    </div>
    <div class="panel">
      <h2>At-risk classes</h2>
      <div class="table-wrap"><table><thead><tr><th class="left">Class</th><th class="left">Reason</th><th>Severity</th></tr></thead>
        <tbody>${D.riskyClasses.length? D.riskyClasses.map(r=>`<tr><td class="left">${CLASS_LABEL[r.ck].replace(/&mdash;/g,'-')}</td><td class="left">${r.reason}</td><td><span class="badge grade-${r.severity==='High'?'dash':'Bplus'}">${r.severity}</span></td></tr>`).join('') : `<tr><td colspan="3" style="text-align:center;padding:16px;color:var(--ink-soft);">No classes currently flagged.</td></tr>`}</tbody>
      </table></div>
    </div>
    <div class="panel">
      <h2>At-risk pupils</h2>
      <div class="panel-sub">${D.riskyPupils.length} pupil(s) flagged for low attendance or below-pass-mark performance.</div>
      <div class="table-wrap" style="max-height:360px;"><table><thead><tr><th class="sn-th">SN</th><th class="left">Name</th><th>Adm. No.</th><th class="left">Class</th><th class="left">Reason(s)</th></tr></thead>
        <tbody>${D.riskyPupils.length? D.riskyPupils.map((p,i)=>`<tr><td class="sn-cell">${i+1}</td><td class="left">${p.name}</td><td class="num">${p.admNo}</td><td class="left">${CLASS_LABEL[p.ck].replace(/&mdash;/g,'-')}</td><td class="left" style="font-size:11px;">${p.reasons.join('; ')}</td></tr>`).join('') : `<tr><td colspan="5" style="text-align:center;padding:16px;color:var(--ink-soft);">No pupils currently flagged.</td></tr>`}</tbody>
      </table></div>
    </div>
  `;
}

function renderSiGoals(body, D){
  const goals = SETTINGS.intel.goals || [];
  const metricOptions = [
    {k:'enrollment', l:'Total Enrollment', val: D.totalPupils},
    {k:'passRate', l:'Pass Rate %', val: D.schoolPassRate},
    {k:'attendance', l:'Attendance Rate %', val: (()=>{ const r=D.byClass.map(c=>c.attRate).filter(v=>v!==null); return r.length?Calc.round1(r.reduce((a,b)=>a+b,0)/r.length):null; })()}
  ];
  body.innerHTML = `
    <div class="panel">
      <h2>Strategic goals</h2>
      <div class="panel-sub">Set a target for a metric this system tracks; progress updates automatically each time you open this page.</div>
      <div class="table-wrap"><table>
        <thead><tr><th class="left">Goal</th><th class="left">Metric</th><th>Target</th><th>Current</th><th>Progress</th><th>Deadline</th><th></th></tr></thead>
        <tbody>${goals.length? goals.map((g,i)=>{
          const metric = metricOptions.find(m=>m.k===g.metric);
          const current = metric? metric.val : null;
          const pct = (current!==null && g.target)? Math.max(0,Math.min(100, Calc.round1(current/g.target*100))) : null;
          return `<tr><td class="left">${g.label}</td><td class="left">${metric?metric.l:g.metric}</td><td class="num">${g.target}</td><td class="num">${current??'—'}</td>
            <td class="num">${pct!==null?pct+'%':'—'}</td><td class="num">${g.deadline? fmtDate(g.deadline):'—'}</td>
            <td><button class="del-col-btn" data-delgoal="${i}">Remove</button></td></tr>`;
        }).join('') : `<tr><td colspan="7" style="text-align:center;padding:16px;color:var(--ink-soft);">No strategic goals set yet.</td></tr>`}</tbody>
      </table></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
        <input type="text" id="giLabel" placeholder="Goal label, e.g. Reach 500 learners" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;flex:1;min-width:200px;">
        <select id="giMetric" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;">${metricOptions.map(m=>`<option value="${m.k}">${m.l}</option>`).join('')}</select>
        <input type="number" id="giTarget" placeholder="Target value" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;width:120px;">
        <input type="date" id="giDeadline" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px;">
        <button class="btn sm" id="giAddBtn">+ Add goal</button>
      </div>
    </div>
  `;
  document.getElementById('giAddBtn').onclick = async ()=>{
    const label = document.getElementById('giLabel').value.trim(); if(!label) return;
    const target = +document.getElementById('giTarget').value; if(!target) { alert('Enter a target value.'); return; }
    SETTINGS.intel.goals = SETTINGS.intel.goals || [];
    SETTINGS.intel.goals.push({ label, metric: document.getElementById('giMetric').value, target, deadline: document.getElementById('giDeadline').value });
    await DB.set('settings', SETTINGS);
    await logAction(`Added strategic goal: ${label}`);
    renderSchoolIntelligence();
  };
  document.querySelectorAll('[data-delgoal]').forEach(btn=> btn.addEventListener('click', async ()=>{
    SETTINGS.intel.goals.splice(+btn.dataset.delgoal,1);
    await DB.set('settings', SETTINGS);
    renderSchoolIntelligence();
  }));
}

function buildBrief(D, health){
  const lines = [];
  if(D.termSeries.length>=2){
    const last=D.termSeries[D.termSeries.length-1], prev=D.termSeries[D.termSeries.length-2];
    if(prev.pupils>0){ const g = Calc.round1((last.pupils-prev.pupils)/prev.pupils*100); lines.push(`Enrollment ${g>=0?'increased':'decreased'} by ${Math.abs(g)}% this term (${prev.pupils} &rarr; ${last.pupils}).`); }
    if(prev.passRate!==null && last.passRate!==null){ const d = Calc.round1(last.passRate-prev.passRate); lines.push(`Pass rate ${d>=0?'improved':'declined'} by ${Math.abs(d)} point(s), now at ${last.passRate}%.`); }
    if(prev.attRate!==null && last.attRate!==null){ const d = Calc.round1(last.attRate-prev.attRate); lines.push(`Attendance ${d>=0?'improved':'declined'} by ${Math.abs(d)} point(s), now at ${last.attRate}%.`); }
  }
  if(D.totalMale && D.totalFemale){
    const diff = Calc.round1(Math.abs(D.totalMale-D.totalFemale)/D.totalPupils*100);
    lines.push(`${D.totalFemale>D.totalMale?'Female':'Male'} enrollment currently exceeds ${D.totalFemale>D.totalMale?'male':'female'} enrollment by ${diff}%.`);
  }
  if(D.pupilTeacherRatio!==null) lines.push(`Pupil&ndash;teacher ratio stands at ${D.pupilTeacherRatio}:1.`);
  if(health.overall!==null) lines.push(`Overall School Health Index is ${health.overall}/100 (${healthBand(health.overall).label}).`);
  return lines;
}

function renderSiBrief(body, D, health){
  const brief = buildBrief(D, health);
  const recs = D.recommendations || [];
  body.innerHTML = `
    <div class="panel">
      <h2>Principal's Executive Brief</h2>
      <div class="panel-sub">Auto-generated from real term-over-term changes (template sentences, not a language model).</div>
      ${brief.length? `<ul style="margin:0;padding-left:18px;line-height:1.9;">${brief.map(l=>`<li>${l}</li>`).join('')}</ul>` : `<div class="empty-note">Not enough recorded history yet to generate a brief.</div>`}
      <div class="panel-sub" style="margin-top:14px;">Key challenges &amp; recommended actions</div>
      <ul style="margin:0;padding-left:18px;line-height:1.9;">${recs.filter(r=>r.level!=='Info').map(r=>`<li>${r.text}</li>`).join('') || '<li>No significant challenges flagged.</li>'}</ul>
    </div>
    <div class="panel">
      <h2>Ask a question</h2>
      <div class="panel-sub">Pattern-matched quick answers from real data &mdash; not a general AI assistant. Try one of these, or type your own using similar wording.</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
        ${['Which class performs best?','Which subjects need intervention?','Which classes have the lowest attendance?','Compare this term with last term','Predict next term enrollment'].map(q=>`<button class="btn line sm" data-siask="${escAttr(q)}">${q}</button>`).join('')}
      </div>
      <div style="display:flex;gap:8px;"><input type="text" id="siAskInput" placeholder="Ask about enrollment, attendance, pass rate, subjects, teachers…" style="flex:1;padding:8px 10px;border:1px solid var(--line);border-radius:8px;"><button class="btn sm" id="siAskBtn">Ask</button></div>
      <div id="siAskAnswer" style="margin-top:12px;"></div>
    </div>
  `;
  const answerBox = document.getElementById('siAskAnswer');
  function ask(q){ answerBox.innerHTML = `<div class="empty-note">${answerIntelQuestion(q, D, health)}</div>`; }
  document.querySelectorAll('[data-siask]').forEach(btn=> btn.onclick = ()=> ask(btn.dataset.siask));
  document.getElementById('siAskBtn').onclick = ()=> ask(document.getElementById('siAskInput').value);
  document.getElementById('siAskInput').addEventListener('keydown', e=>{ if(e.key==='Enter') ask(e.target.value); });
}

function answerIntelQuestion(q, D, health){
  const s = (q||'').toLowerCase();
  if(/best|top.*class|top.*perform/.test(s)){
    const best = D.byClass.filter(r=>r.avg!==null).sort((a,b)=>b.avg-a.avg)[0];
    return best? `${CLASS_LABEL[best.ck].replace(/&mdash;/g,'-')} performs best this term, averaging ${best.avg}%.` : 'Not enough data to answer that yet.';
  }
  if(/intervention|need.*help|underperform|weak subject/.test(s)){
    const subjEntries = Object.entries(D.subjectAvg).map(([code,v])=>({label:v.label, avg: Calc.round1(v.vals.reduce((a,b)=>a+b,0)/v.vals.length)})).sort((a,b)=>a.avg-b.avg);
    const threshold = D.schoolAvg!==null ? D.schoolAvg - 10 : 50;
    const flagged = subjEntries.filter(su=> su.avg < threshold);
    if(!subjEntries.length) return 'Not enough subject data yet.';
    return flagged.length? `Subjects most in need of intervention: ${flagged.slice(0,3).map(s=>`${s.label} (${s.avg}%)`).join(', ')}.` : `No subject is significantly below the school average (${D.schoolAvg}%) right now.`;
  }
  if(/lowest attendance|worst attendance/.test(s)){
    const worst = D.byClass.filter(r=>r.attRate!==null).sort((a,b)=>a.attRate-b.attRate)[0];
    return worst? `${CLASS_LABEL[worst.ck].replace(/&mdash;/g,'-')} has the lowest attendance rate at ${worst.attRate}%.` : 'No attendance registers saved yet this term.';
  }
  if(/workload|highest.*teacher/.test(s)){
    return 'Teacher workload by subject/class count is available on the Teacher Allocation page — this quick-answer view doesn\u2019t yet total it into a single ranking.';
  }
  if(/compare.*term|last term/.test(s)){
    if(D.termSeries.length<2) return 'Need at least 2 recorded terms to compare.';
    const last=D.termSeries[D.termSeries.length-1], prev=D.termSeries[D.termSeries.length-2];
    return `${prev.term} &rarr; ${last.term}: enrollment ${prev.pupils}&rarr;${last.pupils}, pass rate ${prev.passRate??'—'}%&rarr;${last.passRate??'—'}%, attendance ${prev.attRate??'—'}%&rarr;${last.attRate??'—'}%.`;
  }
  if(/predict|forecast|next term|next year/.test(s) && /enroll/.test(s)){
    const f = linearForecast(D.termSeries.map(t=>t.pupils));
    return f? `Projected next-term enrollment: ${f.predicted} (likely range ${f.low}&ndash;${f.high}), based on a simple linear trend.` : 'Need at least 2 recorded terms to project a trend.';
  }
  if(/health|score/.test(s)){
    return health.overall!==null? `Overall School Health Index is ${health.overall}/100 (${healthBand(health.overall).label}).` : 'Not enough data yet to compute a health score.';
  }
  return `I can answer questions about: best-performing class, subjects needing intervention, lowest attendance, comparing this term to last term, enrollment forecast, and the health score. Try rephrasing closer to one of those, or use the quick-question buttons above.`;
}

function exportIntelExcel(D, health, recs){
  const headers = ['Class','Pupils','Average %','Pass Rate %','Attendance %'];
  const rows = D.byClass.map(r=>[CLASS_LABEL[r.ck].replace(/&mdash;/g,'-'), r.count, r.avg??'', r.passRate??'', r.attRate??'']);
  Export.toExcel(headers, rows, `School_Intelligence_${currentTermName().replace(/\s+/g,'_')}`, 'By Class');
}
function exportIntelPdf(D, health, recs){
  const headers = ['Class','Pupils','Average %','Pass Rate %','Attendance %'];
  const rows = D.byClass.map(r=>[CLASS_LABEL[r.ck].replace(/&mdash;/g,'-'), r.count, r.avg??'', r.passRate??'', r.attRate??'']);
  Export.toPDF(`School Intelligence - ${currentTermName()}`, headers, rows, `School_Intelligence_${currentTermName().replace(/\s+/g,'_')}`);
}
function printIntelReport(D, health, recs){
  const band = healthBand(health.overall);
  const brief = buildBrief(D, health);
  const html = `<h1>Executive Report</h1><div class="meta">${SETTINGS.schoolName} &mdash; ${currentTermName()}</div>
    <div class="stat-grid" style="margin:16px 0;">
      <div class="stat-card"><div class="label">Total Enrollment</div><div class="value">${D.totalPupils}</div></div>
      <div class="stat-card"><div class="label">Pass Rate</div><div class="value">${D.schoolPassRate??'—'}%</div></div>
      <div class="stat-card"><div class="label">Pupil-Teacher Ratio</div><div class="value">${D.pupilTeacherRatio??'—'}:1</div></div>
      <div class="stat-card"><div class="label">Health Index</div><div class="value">${health.overall??'—'}/100 (${band.label})</div></div>
    </div>
    <h2>Class-by-class</h2>
    <table><thead><tr><th class="left">Class</th><th>Pupils</th><th>Average %</th><th>Pass Rate %</th><th>Attendance %</th></tr></thead>
    <tbody>${D.byClass.map(r=>`<tr><td class="left">${CLASS_LABEL[r.ck].replace(/&mdash;/g,'-')}</td><td>${r.count}</td><td>${r.avg??'—'}</td><td>${r.passRate??'—'}</td><td>${r.attRate??'—'}</td></tr>`).join('')}</tbody></table>
    <h2>Executive Brief</h2>
    <ul>${brief.map(l=>`<li>${l}</li>`).join('')}</ul>
    <h2>Recommendations</h2>
    <ul>${recs.map(r=>`<li>[${r.level}] ${r.text}</li>`).join('')}</ul>`;
  Export.printSection(html, 'Executive Report', 'portrait');
}
