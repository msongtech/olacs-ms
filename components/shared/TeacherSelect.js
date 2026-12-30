export default function TeacherSelect({ teachers, value, ...props }) {
  const known = teachers.some((t) => t.name === value);
  return (
    <select defaultValue={known ? value : ''} {...props}>
      <option value="">— Unassigned —</option>
      {teachers.map((t, i) => <option key={i} value={t.name}>{t.name}</option>)}
    </select>
  );
}
