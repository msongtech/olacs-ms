import { useRef, useState } from 'react';
import Modal from '../../shared/Modal';
import Qualifications from './Qualifications';

const BLANK = { name: '', teacherId: '', nrc: '', dob: '', gender: '', phone: '', email: '', qualifications: [], status: 'Active', photo: '' };
const blankQualification = () => ({ name: '', institution: '', type: 'Certificate' });

function toList(value) {
  if (Array.isArray(value)) return value;
  return value ? [{ name: value, institution: '', type: 'Certificate' }] : [];
}

export default function TeacherModal({ teachers, index, onClose, onDone }) {
  const isNew = index === null;
  const teacher = isNew ? BLANK : teachers[index];
  const [form, setForm] = useState(() => ({
    ...Object.fromEntries(Object.keys(BLANK).map((k) => [k, teacher[k] || ''])),
    status: teacher.status || 'Active',
  }));
  const nextId = useRef(0);
  const [qualifications, setQualifications] = useState(() => {
    const list = toList(teacher.qualifications);
    return (list.length ? list : [blankQualification()]).map((q) => ({ ...q, key: nextId.current++ }));
  });

  const input = (field, type) => (
    <input type={type} value={form[field]} onChange={(e) => setForm({ ...form, [field]: e.target.value })} />
  );

  const pickPhoto = (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setForm((current) => ({ ...current, photo: reader.result }));
    reader.readAsDataURL(file);
  };

  const remove = async () => {
    if (!confirm('Remove this teacher?')) return;
    teachers.splice(index, 1);
    await DB.set('teachers', teachers);
    await logAction('Removed a teacher');
    onDone();
  };

  const save = async () => {
    const name = form.name.trim();
    if (!name) { alert('Please enter the teacher’s name.'); return; }
    const record = isNew ? { ...BLANK } : teacher;
    Object.assign(record, {
      name, teacherId: form.teacherId.trim(), nrc: form.nrc.trim(), dob: form.dob, gender: form.gender,
      phone: form.phone, email: form.email, status: form.status,
      qualifications: qualifications
        .map((q) => ({ name: q.name.trim(), institution: q.institution.trim(), type: q.type }))
        .filter((q) => q.name || q.institution),
    });
    if (form.photo.startsWith('data:')) record.photo = form.photo;
    if (isNew) teachers.push(record);
    await DB.set('teachers', teachers);
    await logAction(`${isNew ? 'Added' : 'Updated'} teacher ${record.name}`);
    onDone();
  };

  return (
    <Modal title={isNew ? 'Add teacher' : teacher.name} subtitle="Teacher profile" onClose={onClose}>
      <div className="img-upload-row" style={{ marginBottom: 14 }}>
        <img className="img-preview" src={form.photo || undefined} alt="" />
        <input type="file" accept="image/*" onChange={pickPhoto} />
      </div>
      <div className="field-grid">
        <div className="field"><label>Full name</label>{input('name')}</div>
        <div className="field"><label>Teacher ID</label>{input('teacherId')}</div>
        <div className="field"><label>NRC</label>{input('nrc')}</div>
        <div className="field"><label>Date of birth</label>{input('dob', 'date')}</div>
        <div className="field"><label>Gender</label>
          <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
            <option value="">—</option><option value="M">Male</option><option value="F">Female</option>
          </select>
        </div>
        <div className="field"><label>Phone</label>{input('phone')}</div>
        <div className="field"><label>Email</label>{input('email')}</div>
        <div className="field"><label>Employment status</label>
          <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option>Active</option><option>On Leave</option><option>Former</option>
          </select>
        </div>
      </div>
      {teacher.userUid && <div className="empty-note" style={{ marginTop: 10 }}>Linked login account: <b>{teacher.username || teacher.email || 'Teacher'}</b>. Complete or edit this teacher profile here at any time.</div>}
      <Qualifications items={qualifications} onChange={setQualifications}
        onAdd={() => setQualifications([...qualifications, { ...blankQualification(), key: nextId.current++ }])} />
      <div className="empty-note" style={{ marginTop: 14 }}>ℹ&nbsp; Subject and class assignments are handled separately once this teacher is saved — use <b>Subject Allocation</b> and <b>Teacher Allocation</b> from the sidebar.</div>
      <div className="modal-actions">
        {!isNew && <button className="btn line sm" style={{ marginRight: 'auto', color: 'var(--bad)' }} onClick={remove}>Remove</button>}
        <button className="btn line sm" onClick={onClose}>Cancel</button>
        <button className="btn sm" onClick={save}>Save</button>
      </div>
    </Modal>
  );
}
