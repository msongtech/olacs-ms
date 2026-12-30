import { classLabel } from '../shared/format';

async function load() {
  const rows = [];
  for (const ck of ALL_CLASS_ORDER) {
    const pupils = await loadClassData(App.currentTermId, ck);
    rows.push({ ck, count: pupils.length });
  }
  return { rows };
}

function View({ rows }) {
  const open = (ck) => { App.currentClass = ck; goPage('markschedule'); };
  return (
    <>
      <div className="page-head"><div><h1>Classes</h1><div className="meta">{`${ALL_CLASS_ORDER.length} classes configured for ${currentTermName()}`}</div></div></div>
      <div className="panel"><div className="table-wrap"><table>
        <thead><tr><th className="sn-th">SN</th><th className="left">Class</th><th>Pupils</th><th>Subjects</th><th /></tr></thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.ck}>
              <td className="sn-cell">{i + 1}</td>
              <td className="name-cell">{classLabel(row.ck)}</td>
              <td className="num">{row.count}</td>
              <td className="num">{subjectsFor(row.ck).length}</td>
              <td><button className="edit-col-btn" data-go={row.ck} onClick={() => open(row.ck)}>Open mark schedule</button></td>
            </tr>
          ))}
        </tbody>
      </table></div></div>
    </>
  );
}

const Classes = { load, View };
export default Classes;
