import { useState } from 'react';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const long = (date, extra) => date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...extra });

function inMonth(people, month) {
  return people
    .map((p) => {
      const match = String(p.dob || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
      return match && Number(match[2]) - 1 === month ? { ...p, day: Number(match[3]) } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.day - b.day);
}

function Calendar({ person, year, month, onClose }) {
  const blanks = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  return (
    <div onClick={(e) => e.target === e.currentTarget && onClose()}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }}>
      <div className="panel" style={{ width: 320, maxWidth: '100%', margin: 0 }}>
        <h2>{person.name}</h2>
        <div className="panel-sub">{long(new Date(year, month, person.day), { year: 'numeric' })}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 2, fontSize: 12 }}>
          {WEEKDAYS.map((d) => <div key={d} style={{ textAlign: 'center', fontWeight: 600 }}>{d}</div>)}
          {Array.from({ length: blanks }, (_, i) => <div key={'blank' + i} />)}
          {Array.from({ length: days }, (_, i) => (
            <div key={i} style={{ padding: '8px 0', textAlign: 'center', borderRadius: 8, ...(i + 1 === person.day && { background: 'var(--maroon)', color: '#fff', fontWeight: 700 }) }}>{i + 1}</div>
          ))}
        </div>
        <button className="btn sm" style={{ marginTop: 12 }} onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

export default function Birthdays({ pupils, teachers }) {
  const [selected, setSelected] = useState(null);
  const now = new Date();
  const month = now.getMonth();
  const year = now.getFullYear();

  const column = (title, people) => {
    const list = inMonth(people, month);
    return (
      <div style={{ flex: 1, minWidth: 240 }}>
        <h3 style={{ margin: '0 0 8px' }}>{`${title} (${list.length})`}</h3>
        <div style={{ maxHeight: 260, overflow: 'auto' }}>
          {list.map((p, i) => (
            <button type="button" key={i} onClick={() => setSelected(p)}
              style={{ display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 0, borderBottom: '1px solid var(--line)', padding: '7px 0', cursor: 'pointer', color: 'inherit' }}>
              <b>{p.name}</b>
              <div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>{long(new Date(year, month, p.day))}{p.extra ? ' · ' + p.extra : ''}</div>
            </button>
          ))}
          {!list.length && <div className="empty-note">No birthdays this month.</div>}
        </div>
      </div>
    );
  };

  return (
    <div className="panel" id="birthdayPanel">
      <h2>{`${now.toLocaleDateString('en-GB', { month: 'long' })} birthdays`}</h2>
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>{column('Pupils', pupils)}{column('Teachers', teachers)}</div>
      {selected && <Calendar person={selected} year={year} month={month} onClose={() => setSelected(null)} />}
    </div>
  );
}
