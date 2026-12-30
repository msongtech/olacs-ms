import { useRef, useState } from 'react';
import ClassChips from '../shared/ClassChips';
import SearchBar from '../table/SearchBar';
import SortHeader from '../table/SortHeader';
import Pagination from '../table/Pagination';
import { useTable } from '../table/useTable';
import { classLabel, percent } from '../shared/format';

const COLUMNS = [
  { key: 'obtained', label: 'Marks Obtained', short: 'Marks Obtained', value: (r) => r.c.marksObtained, cell: (r) => r.c.marksObtained ?? '—' },
  { key: 'total', label: 'Total Marks', short: 'Total Marks', value: (r) => r.c.marksPossible, cell: (r) => r.c.marksPossible || '—' },
  { key: 'pct', label: 'Overall %', short: 'Overall %', value: (r) => r.c.overall, cell: (r) => percent(r.c.overall) },
];

async function load() {
  if (MOCK_ORDER.includes(App.currentClass)) App.currentClass = 'GRADE 1';
  const ck = App.currentClass;
  const pupils = await loadClassData(App.currentTermId, ck);
  const computed = pupils.map((s) => ({ s, c: computeStudent(s, subjectsForStudent(s, ck), ck) }));
  computed.sort((a, b) => (b.c.overall ?? -1) - (a.c.overall ?? -1));
  const positions = Calc.ranked(computed.map((r) => r.c), (c) => c.overall);
  return { ck, rows: computed.map((r, ord) => ({ ...r, ord, pos: positions[ord] })) };
}

function View({ ck, rows, reload }) {
  App.rankColsHidden = App.rankColsHidden || {};
  const [hidden, setHidden] = useState({ ...App.rankColsHidden });
  const [choosing, setChoosing] = useState(false);
  const tableRef = useRef(null);
  const table = useTable('rankTable', rows, [(r) => r.s.name, (r) => r.s.admNo]);
  const shown = COLUMNS.filter((c) => !hidden[c.key]);
  const showGrade = !hidden.grade;
  const title = classLabel(ck);
  const fileName = `Class_Rankings_${CLASS_LABEL[ck].replace(/&mdash;| /g, '_')}`;

  const toggle = (key, visible) => {
    App.rankColsHidden[key] = !visible;
    setHidden({ ...App.rankColsHidden });
  };
  const exportRows = (blankPercent) => table.filtered.map((r) => {
    const row = [r.pos ?? '', r.s.name];
    if (!hidden.obtained) row.push(r.c.marksObtained ?? '');
    if (!hidden.total) row.push(r.c.marksPossible ?? '');
    if (!hidden.pct) row.push(blankPercent(r.c.overall));
    if (showGrade) row.push(r.c.grade.l);
    return row;
  });
  const headers = (first) => [first, 'Name', ...shown.map((c) => c.short), ...(showGrade ? ['Grade'] : [])];

  return (
    <>
      <ClassChips activeKey={ck} onSelect={reload} />
      <div className="page-head">
        <div><h1>Class Rankings</h1><div className="meta">{title} · ranked by overall %</div></div>
        <div className="head-actions">
          <button className="btn line sm" onClick={() => setChoosing(!choosing)}>Hide/Show columns</button>
          <button className="btn line sm" onClick={() => Export.printSection(`<h1>Class Rankings &mdash; ${title}</h1><div class="meta">${currentTermName()}</div>${tableRef.current.outerHTML}`, 'Class Rankings')}>Print</button>
          <button className="btn line sm" onClick={() => Export.toExcel(headers('Position'), exportRows((v) => v ?? ''), fileName, 'Rankings')}>Export Excel</button>
          <button className="btn line sm" onClick={() => Export.toPDF(`Class Rankings - ${title}`, headers('Pos'), exportRows((v) => (v !== null ? v + '%' : '')), fileName)}>Export PDF</button>
        </div>
      </div>
      {choosing && (
        <div className="panel">
          {[...COLUMNS, { key: 'grade', label: 'Grade' }].map((c) => (
            <label key={c.key} style={{ fontSize: 12.5, marginRight: 16 }}>
              <input type="checkbox" checked={!hidden[c.key]} onChange={(e) => toggle(c.key, e.target.checked)} /> {c.label}
            </label>
          ))}
        </div>
      )}
      <div className="panel">
        <SearchBar table={table} placeholder="Search name, admission no.…" />
        <div className="table-wrap freeze-col"><table id="rankTable" ref={tableRef}>
          <thead><tr>
            <th className="sn-th">SN</th><th>Position</th>
            <SortHeader table={table} id="name" value={(r) => r.s.name} label="Name" className="left freeze-name" />
            {shown.map((c) => <SortHeader key={c.key} table={table} id={c.key} value={c.value} label={c.label} />)}
            {showGrade && <th>Grade</th>}
          </tr></thead>
          <tbody>
            {table.page.pageRows.map((r) => (
              <tr key={r.ord}>
                <td className="sn-cell">{r.ord + 1}</td><td className="num">{r.pos ?? '—'}</td>
                <td className="name-cell freeze-name">{r.s.name}</td>
                {shown.map((c) => <td key={c.key} className="num">{c.cell(r)}</td>)}
                {showGrade && <td><span className={`badge grade-${r.c.grade.cls}`}>{r.c.grade.l}</span></td>}
              </tr>
            ))}
            {!table.page.pageRows.length && <tr><td colSpan={7} style={{ textAlign: 'center', padding: 20, color: 'var(--ink-soft)' }}>No pupils to rank.</td></tr>}
          </tbody>
        </table></div>
        <Pagination table={table} />
      </div>
    </>
  );
}

const Rankings = { load, View };
export default Rankings;
