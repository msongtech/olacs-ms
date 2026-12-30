import { useRef } from 'react';
import TeacherSelect from '../shared/TeacherSelect';
import { classLabel } from '../shared/format';

async function load() {
  const teachers = await syncTeacherAccountsToRoster();
  return { teachers, allocations: await DB.get('subjectAllocations', {}) };
}

function View({ teachers, allocations }) {
  const table = useRef(null);
  const rows = ALL_CLASS_ORDER.flatMap((ck) => subjectsFor(ck).map((subject) => ({ ck, subject, key: ck + '::' + subject })));

  const save = async () => {
    table.current.querySelectorAll('[data-alloc]').forEach((select) => {
      if (select.value) allocations[select.dataset.alloc] = select.value;
      else delete allocations[select.dataset.alloc];
    });
    await DB.set('subjectAllocations', allocations);
    await logAction('Updated subject allocations');
    alert('Saved.');
  };

  return (
    <>
      <div className="page-head"><div><h1>Subject Allocation</h1><div className="meta">Assign which teacher covers each subject, per class</div></div></div>
      {!teachers.length && <div className="empty-note">Add teachers first (Teachers page) before allocating subjects.</div>}
      <div className="panel"><div className="table-wrap"><table ref={table}>
        <thead><tr><th className="sn-th">SN</th><th className="left">Class</th><th className="left">Subject</th><th>Teacher</th></tr></thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.key}>
              <td className="sn-cell">{i + 1}</td>
              <td className="left">{classLabel(row.ck)}</td>
              <td className="left">{subjName(row.subject)}</td>
              <td><TeacherSelect teachers={teachers} value={allocations[row.key]} data-alloc={row.key} /></td>
            </tr>
          ))}
        </tbody>
      </table></div></div>
      <div className="modal-actions"><button className="btn sm" id="saveAllocBtn" onClick={save}>Save allocations</button></div>
    </>
  );
}

const SubjectAllocation = { load, View };
export default SubjectAllocation;
