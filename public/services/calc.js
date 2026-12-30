/* =====================================================================================
   CALCULATIONS MODULE (shared/calculations.js)
===================================================================================== */
const Calc = (function(){
  function subjectAverage(cat1, cat2){
    const a = (typeof cat1 === 'number') ? cat1 : null;
    const b = (typeof cat2 === 'number') ? cat2 : null;
    if(a===null && b===null) return null;
    if(a===null) return b;
    if(b===null) return a;
    return round1((a+b)/2);
  }
  function toPct(raw, maxScore){ if(raw===null||raw===undefined) return null; return round1((raw/maxScore)*100); }
  function overallAverage(subjectPcts){
    const vals = subjectPcts.filter(v=>typeof v==='number');
    if(!vals.length) return null;
    return round1(vals.reduce((x,y)=>x+y,0)/vals.length);
  }
  function total(subjectPcts){
    const vals = subjectPcts.filter(v=>typeof v==='number');
    if(!vals.length) return null;
    return round1(vals.reduce((x,y)=>x+y,0));
  }
  function scaleFor(group){ return gradingGroups()[group].scale || DEFAULT_GRADING_SCALE; }
  function grade(pct, group){
    if(pct===null || pct===undefined) return {l:'—', cls:'dash'};
    const sc = scaleFor(group||'lower');
    for(const band of sc){ if(pct >= band.min) return {l:band.label, cls:band.cls}; }
    return {l:'D', cls:'D'};
  }
  function remark(pct, group){
    if(pct===null||pct===undefined) return '';
    const sc = scaleFor(group||'lower');
    for(const band of sc){ if(pct >= band.min) return band.remark || defaultRemark(pct); }
    return defaultRemark(pct);
  }
  function defaultRemark(pct){
    if(pct>=90) return 'Excellent';
    if(pct>=80) return 'Very Good';
    if(pct>=70) return 'Good';
    if(pct>=60) return 'Average';
    if(pct>=50) return 'Below Average';
    if(pct>=40) return 'Pass';
    return 'Unsatisfactory';
  }
  function gradingGroups(){ return (SETTINGS && SETTINGS.gradingGroups) || DEFAULT_GRADING_GROUPS; }
  function groupFor(ck, termId){ return BEST_SIX_CLASSES.has(ck, termId) ? 'upper' : 'lower'; }
  function maxScoreFor(ck){ return gradingGroups()[groupFor(ck)].maxScore; }
  function passMarkFor(ck){ return gradingGroups()[groupFor(ck)].passMark; }
  function round1(n){ return Math.round(n*10)/10; }
  function ranked(students, keyFn){
    const withVal = students.map((s,i)=>({i, v: keyFn(s)})).filter(x=>typeof x.v==='number');
    withVal.sort((a,b)=>b.v-a.v);
    const posMap = {}; let lastVal=null, lastPos=0;
    withVal.forEach((x,idx)=>{ if(x.v !== lastVal){ lastPos = idx+1; lastVal = x.v; } posMap[x.i] = lastPos; });
    return posMap;
  }
  // Best Six: subjects (raw, out of maxScore), take top 6 raw values, sum (max = maxScore*6), convert to %
  function bestSix(subjRaw, maxScore){
    const scaled = subjRaw.filter(v=>typeof v==='number');
    scaled.sort((a,b)=>b-a);
    const top6 = scaled.slice(0,6);
    const maxPossible = maxScore*6;
    const rawTotal = top6.length ? round1(top6.reduce((a,b)=>a+b,0)) : null;
    const pct = rawTotal!==null ? round1((rawTotal/maxPossible)*100) : null;
    return { top6, rawTotal, pct, maxRaw:maxPossible, maxScore };
  }
  return { subjectAverage, toPct, overallAverage, total, grade, remark, gradingGroups, groupFor, maxScoreFor, passMarkFor, round1, ranked, bestSix };
})();

const DEFAULT_GRADING_SCALE = [
  {min:90, label:'A+', cls:'Aplus', remark:'Excellent'}, {min:80, label:'A', cls:'A', remark:'Very Good'},
  {min:70, label:'B+', cls:'Bplus', remark:'Good'}, {min:60, label:'B', cls:'B', remark:'Average'},
  {min:50, label:'C+', cls:'Cplus', remark:'Below Average'}, {min:40, label:'C', cls:'C', remark:'Pass'},
  {min:0,  label:'D',  cls:'D', remark:'Unsatisfactory'}
];
const DEFAULT_GRADING_GROUPS = {
  lower: { label:'Baby Class – Grade 3', maxScore:100, passMark:40, scale: DEFAULT_GRADING_SCALE },
  upper: { label:'Grade 4 – Grade 7', maxScore:150, passMark:40, scale: DEFAULT_GRADING_SCALE }
};

