import Avatar from '../../shared/Avatar';

export default function StaffStrip({ teachers }) {
  return (
    <div className="panel">
      <h2>Teaching staff</h2>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {teachers.map((t, i) => (
          <div key={i} style={{ textAlign: 'center', width: 70 }}>
            <Avatar photo={t.photo} name={t.name} size={52} style={{ margin: '0 auto' }} />
            <div style={{ fontSize: 10.5, marginTop: 4, color: 'var(--ink-soft)' }}>{t.name.split(' ')[0]}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
