import { Fragment } from 'react';
import { classLabel } from './format';

export default function ClassChips({ activeKey, onSelect }) {
  const groups = Object.entries(SCHOOL_SECTIONS)
    .map(([key, label]) => ({ label, keys: CLASS_ORDER.filter((ck) => schoolSectionOf(ck) === key) }))
    .filter((group) => group.keys.length);

  return (
    <div className="class-strip">
      {groups.map((group) => (
        <Fragment key={group.label}>
          <div className="chip-group-label">{group.label}</div>
          {group.keys.map((ck) => (
            <div key={ck} className={ck === activeKey ? 'class-chip active' : 'class-chip'} data-class={ck}
              onClick={() => { App.currentClass = ck; onSelect(); }}>
              <span>{classLabel(ck, '—')}</span>
            </div>
          ))}
        </Fragment>
      ))}
    </div>
  );
}
