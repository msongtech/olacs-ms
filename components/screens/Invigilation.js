import { useRef } from 'react';
import { classLabel } from '../shared/format';
import TeacherOptions from '../shared/TeacherOptions';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

async function load() {
  const teachers = await DB.get('teachers', []);
  App.invigSet = App.invigSet || 'main'; // main | nursery
  const nursery = App.invigSet === 'nursery';
  const wanted = nursery
    ? ['BABY', 'MIDDLE', 'RECEPTION']
    : ['GRADE 1', 'GRADE 2', 'GRADE 3', 'GRADE 4', 'GRADE 5', 'GRADE 6', 'GRADE 7'].concat(MOCK_ORDER);
  const storeKey = nursery ? 'invigilation:nursery' : 'invigilation:main';
  return { teachers, nursery, storeKey, classes: wanted.filter((k) => ALL_CLASS_ORDER.includes(k)), grid: await DB.get(storeKey, {}) };
}

function View({ teachers, nursery, storeKey, classes, grid, reload }) {
  const tableRef = useRef(null);
  const show = (set) => { App.invigSet = set; reload(); };
  const known = (name) => (teachers.some((t) => t.name === name) ? name : '');

  const save = async () => {
    tableRef.current.querySelectorAll('[data-invigcell1]').forEach((first) => {
      const key = first.dataset.invigcell1;
      const second = tableRef.current.querySelector(`[data-invigcell2="${key}"]`);
      const t1 = first.value;
      const t2 = second ? second.value : '';
      if (t1 || t2) grid[key] = { t1, t2 };
      else delete grid[key];
    });
    await DB.set(storeKey, grid);
    await logAction(`Updated ${nursery ? 'Nursery' : 'Grades 1-7'} invigilation timetable`);
    alert('Saved.');
  };

  const print = () => {
    const rows = DAYS.map((day) => `<tr><td class="left" style="font-weight:600;">${day}</td>${classes.map((ck) => {
      const cell = grid[day + '::' + ck] || {};
      const names = [cell.t1, cell.t2].filter(Boolean).map((n) => escAttr(n));
      return `<td>${names.length ? names.join('<br>') : '—'}</td>`;
    }).join('')}</tr>`).join('');
    Export.printSection(`<h1>Invigilation Timetable</h1><div class="meta">${nursery ? 'Nursery (Baby / Middle / Reception)' : 'Grades 1-7'} &middot; ${currentTermName()}</div>
      <table><thead><tr><th class="left">Day</th>${classes.map((ck) => `<th>${classLabel(ck)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`, 'Invigilation Timetable');
  };

  return (
    <>
      <div className="page-head">
        <div><h1>Invigilation Timetable</h1><div className="meta">A separate schedule from the teaching timetable — who invigilates which class, each day</div></div>
        <div className="head-actions">
          <button className={`btn ${nursery ? 'line' : 'gold'} sm`} onClick={() => show('main')}>Grades 1–7</button>
          <button className={`btn ${nursery ? 'gold' : 'line'} sm`} onClick={() => show('nursery')}>Nursery (Baby / Middle / Reception)</button>
        </div>
      </div>
      {!teachers.length && <div className="empty-note">Add teachers first (Teachers page) so they appear in the dropdowns below.</div>}
      <div className="empty-note">ℹ&nbsp; Assign up to two invigilators per session — Teacher 2 is optional; leave it blank if only one teacher is needed.</div>
      <div className="panel"><div className="table-wrap"><table id="invigTable" ref={tableRef} key={storeKey}>
        <thead><tr><th className="left">Day</th>{classes.map((ck) => <th key={ck}>{classLabel(ck)}</th>)}</tr></thead>
        <tbody>
          {DAYS.map((day) => (
            <tr key={day}>
              <td className="left" style={{ fontWeight: 600 }}>{day}</td>
              {classes.map((ck) => {
                const key = day + '::' + ck;
                const cell = grid[key] || {};
                return (
                  <td key={ck} className="subj-cell">
                    <select data-invigcell1={key} defaultValue={known(cell.t1)} style={{ width: 120, marginBottom: 3 }}>
                      <option value="">— Teacher 1 —</option><TeacherOptions teachers={teachers} />
                    </select>
                    <select data-invigcell2={key} defaultValue={known(cell.t2)} style={{ width: 120 }}>
                      <option value="">— Teacher 2 (optional) —</option><TeacherOptions teachers={teachers} />
                    </select>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table></div></div>
      <div className="modal-actions">
        <button className="btn line sm" onClick={print}>Print</button>
        <button className="btn sm" onClick={save}>Save</button>
      </div>
    </>
  );
}

const Invigilation = { load, View };
export default Invigilation;
