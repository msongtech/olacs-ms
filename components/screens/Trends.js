import { useMemo } from 'react';
import ClassChips from '../shared/ClassChips';
import ChartCanvas from '../shared/ChartCanvas';
import { classLabel } from '../shared/format';

async function load() {
  if (MOCK_ORDER.includes(App.currentClass)) App.currentClass = 'GRADE 1';
  const ck = App.currentClass;
  const subjects = subjectsFor(ck);
  const points = [];
  for (const term of App.terms) {
    const pupils = await loadClassData(term.id, ck);
    const overalls = pupils.map((p) => computeStudent(p, subjects, ck).overall).filter((v) => typeof v === 'number');
    points.push({ term: term.name, avg: overalls.length ? Calc.round1(overalls.reduce((a, b) => a + b, 0) / overalls.length) : null });
  }
  return { ck, points };
}

function View({ ck, points, reload }) {
  const config = useMemo(() => ({
    type: 'line',
    data: {
      labels: points.map((p) => p.term),
      datasets: [{ label: 'Overall average %', data: points.map((p) => p.avg), borderColor: '#6E1F2B', backgroundColor: 'rgba(110,31,43,.12)', tension: 0.3, fill: true, spanGaps: true, pointBackgroundColor: '#B9902E', pointRadius: 5 }],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, max: 100, grid: { color: '#EEE3D0' } }, x: { grid: { display: false } } } },
  }), [points]);

  return (
    <>
      <ClassChips activeKey={ck} onSelect={reload} />
      <div className="page-head"><div><h1>Performance Trends</h1><div className="meta">{classLabel(ck)} · overall average across recorded terms</div></div></div>
      {App.terms.length < 2 && <div className="empty-note">Add another term (Academic Records → + Add new term) to start seeing a trend line here.</div>}
      <div className="panel"><div className="chart-box" style={{ height: 300 }}><ChartCanvas id="chTrend" config={config} /></div></div>
    </>
  );
}

const Trends = { load, View };
export default Trends;
