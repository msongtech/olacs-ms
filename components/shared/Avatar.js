export const initials = (name) => (name || '?').split(' ').map((w) => w[0]).slice(0, 2).join('');

export default function Avatar({ photo, name, size, style }) {
  const box = { width: size, height: size, borderRadius: '50%', ...style };
  if (photo) return <img src={photo} alt="" style={{ ...box, objectFit: 'cover' }} />;
  return (
    <div style={{ ...box, background: 'var(--maroon)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size > 40 ? 14 : 11, fontWeight: 600 }}>
      {initials(name)}
    </div>
  );
}
