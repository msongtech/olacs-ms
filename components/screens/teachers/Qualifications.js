const TYPES = ['Certificate', 'Diploma', 'Degree', "Master's Degree", 'PhD'];
const box = { padding: '7px 9px', borderRadius: 7, border: '1px solid var(--line)' };

export default function Qualifications({ items, onChange, onAdd }) {
  const set = (key, field, value) => onChange(items.map((q) => (q.key === key ? { ...q, [field]: value } : q)));
  const remove = (key) => {
    if (items.length <= 1) { alert('At least one qualification row is required (leave it blank if not applicable).'); return; }
    onChange(items.filter((q) => q.key !== key));
  };

  return (
    <>
      <div className="panel-sub" style={{ margin: '14px 0 8px' }}>Qualifications</div>
      {items.map((q) => (
        <div key={q.key} style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
          <input type="text" placeholder="Qualification name" value={q.name} onChange={(e) => set(q.key, 'name', e.target.value)} style={{ ...box, flex: 1.4 }} />
          <input type="text" placeholder="Institution" value={q.institution} onChange={(e) => set(q.key, 'institution', e.target.value)} style={{ ...box, flex: 1.4 }} />
          <select value={q.type} onChange={(e) => set(q.key, 'type', e.target.value)} style={{ ...box, flex: 1 }}>
            {TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
          <button type="button" className="del-col-btn" onClick={() => remove(q.key)}>×</button>
        </div>
      ))}
      <button type="button" className="btn line sm" onClick={onAdd}>+ Add Qualification</button>
    </>
  );
}
