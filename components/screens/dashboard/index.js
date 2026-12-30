import { useMemo } from 'react';
import ChartCanvas from '../../shared/ChartCanvas';
import { classLabel, percent } from '../../shared/format';
import Birthdays from './Birthdays';
import StaffStrip from './StaffStrip';

const mean = (values) => (values.length ? Calc.round1(values.reduce((a, b) => a + b, 0) / values.length) : null);

async function load() {
  const rows = [];
  let reports = 0;
  for (const ck of ALL_CLASS_ORDER) {
    const pupils = await loadClassData(App.currentTermId, ck);
    const subjects = subjectsFor(ck);
    const overalls = pupils.map((s) => computeStudent(s, subjects, ck).overall).filter((v) => typeof v === 'number');
    reports += overalls.length;
    rows.push({ ck, count: pupils.length, avg: mean(overalls) });
  }
  const teachers = await DB.get('teachers', []);

  let present = 0;
  let marked = 0;
  const today = new Date().toISOString().slice(0, 10);
  for (const ck of CLASS_ORDER) {
    const day = (await DB.get(`attendance:${App.currentTermId}:${ck}`, {}))[today];
    Object.values(day || {}).forEach((v) => { marked++; if (v === 'present' || v === 'late') present++; });
  }

  const birthdayPupils = [];
  for (const ck of await visibleClassKeysForSession()) {
    for (const s of await loadClassData(App.currentTermId, ck)) {
      birthdayPupils.push({ name: s.name, dob: s.dob, extra: classLabel(ck) + (s.section ? ' ' + s.section : '') });
    }
  }

  return {
    rows: rows.filter((r) => CLASS_ORDER.includes(r.ck)),
    reports,
    teachers,
    attendance: marked ? Calc.round1((present / marked) * 100) : null,
    online: Object.values((FirebasePresence && FirebasePresence.snapshot) || {}).filter((p) => p.online),
    birthdayPupils,
  };
}

async function exportTermJson() {
  const out = {};
  for (const ck of ALL_CLASS_ORDER) out[ck] = await loadClassData(App.currentTermId, ck);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
  link.download = `${currentTermName().replace(/\s+/g, '_')}_records.json`;
  link.click();
}

function Stat({ color, label, children, note }) {
  return (
    <div className="stat-card" style={{ borderTop: `3px solid ${color}` }}>
      <div className="label">{label}</div><div className="value">{children}</div>{note}
    </div>
  );
}

function useClassCharts(rows) {
  return useMemo(() => {
    const labels = rows.map((r) => classLabel(r.ck, '—'));
    const base = { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } };
    return {
      average: {
        type: 'bar',
        data: { labels, datasets: [{ data: rows.map((r) => r.avg), backgroundColor: rows.map((r) => (r.avg === null ? '#C9BBAA' : r.avg >= 80 ? '#3F6B4A' : r.avg >= 50 ? '#B9902E' : '#9C3B3B')), borderRadius: 6, maxBarThickness: 34 }] },
        options: { ...base, scales: { y: { beginAtZero: true, max: 100, grid: { color: '#EEE3D0' } }, x: { grid: { display: false }, ticks: { font: { size: 10 } } } } },
      },
      roll: {
        type: 'bar',
        data: { labels, datasets: [{ data: rows.map((r) => r.count), backgroundColor: '#B9902E', borderRadius: 6, maxBarThickness: 30 }] },
        options: { ...base, indexAxis: 'y', scales: { x: { beginAtZero: true, grid: { color: '#EEE3D0' } }, y: { grid: { display: false } } } },
      },
    };
  }, [rows]);
}

function View({ rows, reports, teachers, attendance, online, birthdayPupils }) {
  const charts = useClassCharts(rows);
  const roles = {};
  online.forEach((p) => { roles[p.role] = (roles[p.role] || 0) + 1; });
  const breakdown = Object.entries(roles).map(([role, n]) => `${n} ${role}`).join(', ');
  const peers = App.session ? online.filter((p) => p.role === App.session.role).length - 1 : 0;
  const open = (ck) => { App.currentClass = ck; goPage('markschedule'); };

  return (
    <>
      <div className="page-head">
        <div><h1>Dashboard</h1><div className="meta">{SETTINGS.schoolName} — {SETTINGS.motto} · <b>{currentTermName()}</b></div></div>
        <div className="head-actions"><button className="btn line sm" id="exportBtn" onClick={exportTermJson}>Export term (JSON)</button></div>
      </div>
      <div className="stat-grid">
        <Stat color="#6E1F2B" label="Total pupils">{rows.reduce((a, r) => a + r.count, 0)}</Stat>
        <Stat color="#B9902E" label="Total teachers">{teachers.length}</Stat>
        <Stat color="#3F6B4A" label="Total classes">{CLASS_ORDER.length}</Stat>
        <Stat color="#4A6FA5" label="Attendance today">{attendance !== null ? <>{attendance}<small>%</small></> : '—'}</Stat>
        <Stat color="#9C3B3B" label="Reports generated">{reports}</Stat>
        <Stat color="#7C5CBF" label="Active users now"
          note={peers > 0 && <div style={{ fontSize: 10.5, color: 'var(--ink-soft)', marginTop: 4 }}>{`${peers} other ${App.session.role}${peers > 1 ? 's' : ''} online with you`}</div>}>
          {online.length}<small>{FirebasePresence.connected ? breakdown || 'online now' : 'connecting…'}</small>
        </Stat>
      </div>
      <div className="charts-row">
        <div className="panel"><h2>Average performance by class</h2><div className="panel-sub">Overall % per class this term.</div><div className="chart-box"><ChartCanvas id="chDashAvg" config={charts.average} /></div></div>
        <div className="panel"><h2>Roll size</h2><div className="panel-sub">Pupils recorded per class.</div><div className="chart-box"><ChartCanvas id="chDashRoll" config={charts.roll} /></div></div>
      </div>
      <Birthdays pupils={birthdayPupils} teachers={teachers} />
      {teachers.length > 0 && <StaffStrip teachers={teachers.slice(0, 10)} />}
      <div className="panel">
        <h2>Classes at a glance</h2>
        <div className="table-wrap"><table>
          <thead><tr><th className="sn-th">SN</th><th className="left">Class</th><th>Pupils</th><th>Subjects</th><th>Overall average</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.ck} style={{ cursor: 'pointer' }} onClick={() => open(r.ck)}>
                <td className="sn-cell">{i + 1}</td><td className="name-cell">{classLabel(r.ck, '—')}</td>
                <td className="num">{r.count}</td><td className="num">{subjectsFor(r.ck).length}</td><td className="num">{percent(r.avg)}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </>
  );
}

const Dashboard = { load, View };
export default Dashboard;
