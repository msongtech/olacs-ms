import { useRef } from 'react';
import TeacherSelect from '../shared/TeacherSelect';
import { classLabel } from '../shared/format';

const GRADES = ['BABY', 'MIDDLE', 'RECEPTION', 'GRADE 1', 'GRADE 2', 'GRADE 3', 'GRADE 4', 'GRADE 5', 'GRADE 6', 'GRADE 7'];

async function load() {
  const teachers = await syncTeacherAccountsToRoster();
  return {
    teachers,
    classTeachers: await DB.get('classTeachers', {}),
    overallTeachers: await DB.get('overallClassTeachers', {}),
  };
}

function AllocationTable({ heading, column, keys, label, teachers, values, attribute }) {
  return (
    <div className="table-wrap"><table>
      <thead><tr><th className="sn-th">SN</th><th className="left">{heading}</th><th>{column}</th></tr></thead>
      <tbody>
        {keys.map((key, i) => (
          <tr key={key}>
            <td className="sn-cell">{i + 1}</td>
            <td className="left">{label(key)}</td>
            <td><TeacherSelect teachers={teachers} value={values[key]} {...{ [attribute]: key }} /></td>
          </tr>
        ))}
      </tbody>
    </table></div>
  );
}

function View({ teachers, classTeachers, overallTeachers }) {
  const form = useRef(null);
  const collect = (attribute, target) =>
    form.current.querySelectorAll(`[${attribute}]`).forEach((select) => {
      const key = select.getAttribute(attribute);
      if (select.value) target[key] = select.value;
      else delete target[key];
    });

  const save = async () => {
    collect('data-classalloc', classTeachers);
    collect('data-overallalloc', overallTeachers);
    await DB.set('classTeachers', classTeachers);
    await DB.set('overallClassTeachers', overallTeachers);
    await logAction('Updated teacher allocations');
    alert('Saved.');
  };

  return (
    <div ref={form} style={{ display: 'contents' }}>
      <div className="page-head"><div><h1>Teacher Allocation</h1><div className="meta">Overall class teachers are independent of section-level assignments</div></div></div>
      {!teachers.length && <div className="empty-note">Add teachers first (Teachers page) before allocating classes.</div>}
      <div className="panel">
        <h2>Overall class teacher</h2>
        <div className="panel-sub">One teacher with overall responsibility for each grade, regardless of how many sections it has.</div>
        <AllocationTable heading="Grade" column="Class teacher" keys={GRADES} label={(k) => classLabel(k, '—')}
          teachers={teachers} values={overallTeachers} attribute="data-overallalloc" />
      </div>
      <div className="panel">
        <h2>Section / class-unit teachers</h2>
        <div className="panel-sub">Assign a teacher to every class unit currently in the system, including any section classes created in Settings → Classes (e.g. Grade 2A, Grade 2B) and the Grade 7 Exams sittings.</div>
        <AllocationTable heading="Class" column="Section teacher" keys={ALL_CLASS_ORDER} label={(k) => classLabel(k)}
          teachers={teachers} values={classTeachers} attribute="data-classalloc" />
      </div>
      <div className="modal-actions"><button className="btn sm" id="saveClassAllocBtn" onClick={save}>Save</button></div>
    </div>
  );
}

const TeacherAllocation = { load, View };
export default TeacherAllocation;
