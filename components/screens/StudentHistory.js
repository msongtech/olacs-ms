import { useMemo, useRef, useState } from 'react';
import ChartCanvas from '../shared/ChartCanvas';
import { classLabel, percent } from '../shared/format';

async function findRecords(query) {
  const rows = [];
  for (const term of App.terms) {
    for (const ck of ALL_CLASS_ORDER) {
      const pupils = await loadClassData(term.id, ck);
      for (let index = 0; index < pupils.length; index++) {
        const pupil = pupils[index];
        if (!pupil.name.toLowerCase().includes(query)) continue;
        const result = computeStudent(pupil, subjectsForStudent(pupil, ck), ck);
        const attendance = await DB.get(`attendance:${term.id}:${ck}`, {});
        const days = Object.values(attendance).map((day) => day[index]).filter((v) => v !== undefined);
        const present = days.filter((v) => v === 'present' || v === 'late').length;
        rows.push({ term: term.name, ck, name: pupil.name, admNo: pupil.admNo || '—', overall: result.overall, grade: result.grade,
          attPct: days.length ? Calc.round1((present / days.length) * 100) : null });
      }
    }
  }
  return rows;
}

const axes = { y: { beginAtZero: true, max: 100, grid: { color: '#EEE3D0' } }, x: { grid: { display: false }, ticks: { font: { size: 8 } } } };
const options = { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: axes };

function Charts({ rows }) {
  const configs = useMemo(() => {
    const labels = rows.map((r) => `${r.name} (${r.admNo})`);
    return {
      academic: { type: 'line', options, data: { labels, datasets: [{ label: 'Overall %', data: rows.map((r) => r.overall), borderColor: '#6E1F2B', backgroundColor: 'rgba(110,31,43,.12)', tension: 0.25, fill: true, spanGaps: true, pointRadius: 4, pointBackgroundColor: '#B9902E' }] } },
      attendance: { type: 'bar', options, data: { labels, datasets: [{ label: 'Attendance %', data: rows.map((r) => r.attPct), backgroundColor: rows.map((r) => (r.attPct === null ? '#C9BBAA' : r.attPct >= 80 ? '#3F6B4A' : r.attPct >= 50 ? '#B9902E' : '#9C3B3B')), borderRadius: 6 }] } },
    };
  }, [rows]);

  return (
    <div className="charts-row">
      <div className="panel"><h2>Academic performance summary</h2><div className="panel-sub">Overall % by term.</div><div className="chart-box"><ChartCanvas id="chHistAcademic" config={configs.academic} /></div></div>
      <div className="panel"><h2>Attendance summary</h2><div className="panel-sub">Attendance % by term (where recorded).</div><div className="chart-box"><ChartCanvas id="chHistAttendance" config={configs.attendance} /></div></div>
    </div>
  );
}

function View() {
  const [searching, setSearching] = useState(false);
  const [rows, setRows] = useState(null);
  const latest = useRef(0);

  const search = async (event) => {
    const query = event.target.value.trim().toLowerCase();
    const ticket = ++latest.current;
    setRows(null);
    setSearching(query.length >= 2);
    if (query.length < 2) return;
    const found = await findRecords(query);
    if (ticket !== latest.current) return; // a newer search has started
    setSearching(false);
    setRows(found);
  };

  return (
    <>
      <div className="page-head"><div><h1>Student History</h1><div className="meta">Search a pupil&apos;s academic record across every recorded term</div></div></div>
      <div className="panel">
        <div className="field" style={{ maxWidth: 320, marginBottom: 14 }}><label>Pupil name</label><input type="text" id="histSearch" placeholder="Type a name…" onChange={search} /></div>
        <div id="histResults">
          {searching && <div style={{ color: 'var(--ink-soft)', fontSize: 12 }}>Searching…</div>}
          {rows && !rows.length && <div className="empty-note">No matching pupil found in any recorded term.</div>}
          {rows && rows.length > 0 && (
            <div className="table-wrap"><table>
              <thead><tr><th className="sn-th">SN</th><th className="left">Term</th><th className="left">Class</th><th className="left">Name</th><th>Admission No.</th><th>Overall %</th><th>Grade</th><th>Attendance %</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className="sn-cell">{i + 1}</td><td className="left">{r.term}</td><td className="left">{classLabel(r.ck)}</td>
                    <td className="name-cell">{r.name}</td><td className="num">{r.admNo}</td><td className="num">{percent(r.overall)}</td>
                    <td><span className={`badge grade-${r.grade.cls}`}>{r.grade.l}</span></td><td className="num">{percent(r.attPct)}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        </div>
      </div>
      <div id="histCharts">{rows && rows.length > 0 && <Charts rows={rows} />}</div>
    </>
  );
}

const StudentHistory = { load: async () => ({}), View };
export default StudentHistory;
