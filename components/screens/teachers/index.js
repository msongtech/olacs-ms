import { useState } from 'react';
import Avatar from '../../shared/Avatar';
import SearchBar from '../../table/SearchBar';
import SortHeader from '../../table/SortHeader';
import Pagination from '../../table/Pagination';
import { useTable } from '../../table/useTable';
import TeacherModal from './TeacherModal';

async function load() {
  const teachers = await syncTeacherAccountsToRoster();
  const assignments = {};
  for (const t of teachers) assignments[t.name] = await teacherAssignmentsFor(t.name);
  return { teachers, assignments };
}

function View({ teachers, assignments, reload }) {
  const [editing, setEditing] = useState(null); // index, 'new' or null
  const rows = teachers.map((t, i) => ({ t, i }));
  const table = useTable('teachersTable', rows, [(x) => x.t.name, (x) => x.t.teacherId, (x) => x.t.phone]);

  const remove = async (index) => {
    if (!confirm('Remove ' + teachers[index].name + '?')) return;
    teachers.splice(index, 1);
    await DB.set('teachers', teachers);
    await logAction('Removed a teacher');
    reload();
  };
  const done = () => { setEditing(null); reload(); };

  return (
    <>
      <div className="page-head">
        <div><h1>Teachers</h1><div className="meta">{`${teachers.length} staff on record`}</div></div>
        <div className="head-actions"><button className="btn sm" id="addTeacherBtn" onClick={() => setEditing('new')}>+ Add teacher</button></div>
      </div>
      <div className="panel">
        <SearchBar table={table} placeholder="Search name, teacher ID, phone…" />
        <div className="table-wrap freeze-col"><table>
          <thead><tr>
            <th className="sn-th">SN</th><th />
            <SortHeader table={table} id="name" value={(x) => x.t.name} label="Name" className="left freeze-name" />
            <th>Teacher ID</th><th>Class(es)</th><th>Subject(s)</th><th>Phone</th><th>Date of birth</th><th>Status</th><th />
          </tr></thead>
          <tbody>
            {table.page.pageRows.map(({ t, i }) => (
              <tr key={i}>
                <td className="sn-cell">{i + 1}</td>
                <td><Avatar photo={t.photo} name={t.name} size={30} /></td>
                <td className="name-cell freeze-name" onClick={() => setEditing(i)}>{t.name}</td>
                <td className="num">{t.teacherId || '—'}</td>
                <td className="num">{assignments[t.name].classes.join(', ') || '—'}</td>
                <td className="num">{assignments[t.name].subjects.join(', ') || '—'}</td>
                <td className="num">{t.phone || '—'}</td>
                <td className="num">{fmtDate(t.dob)}</td>
                <td><span className={`badge grade-${t.status === 'Active' ? 'A' : 'dash'}`}>{t.status || 'Active'}</span></td>
                <td><button className="edit-col-btn" onClick={() => setEditing(i)}>Edit</button>{' '}<button className="del-col-btn" onClick={() => remove(i)}>Remove</button></td>
              </tr>
            ))}
            {!table.page.pageRows.length && <tr><td colSpan={10} style={{ textAlign: 'center', padding: 20, color: 'var(--ink-soft)' }}>No teachers added yet.</td></tr>}
          </tbody>
        </table></div>
        <Pagination table={table} />
      </div>
      {editing !== null && (
        <TeacherModal teachers={teachers} index={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onDone={done} />
      )}
    </>
  );
}

const Teachers = { load, View };
export default Teachers;
