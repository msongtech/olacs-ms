export default function TeacherOptions({ teachers }) {
  return teachers.map((t, i) => <option key={i} value={t.name}>{t.name}</option>);
}
