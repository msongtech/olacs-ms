import { useRef } from 'react';
import { classLabel } from '../shared/format';

const PROMOTION_ORDER = ['BABY', 'MIDDLE', 'RECEPTION', 'GRADE 1', 'GRADE 2', 'GRADE 3', 'GRADE 4', 'GRADE 5', 'GRADE 6', 'GRADE 7'];

async function load() {
  const fromCk = App.currentClass && ALL_CLASS_ORDER.includes(App.currentClass) ? App.currentClass : 'GRADE 1';
  const index = PROMOTION_ORDER.indexOf(fromCk);
  const suggested = index >= 0 ? PROMOTION_ORDER[index + 1] || null : null;
  const toCk = App.promoTo && ALL_CLASS_ORDER.includes(App.promoTo) ? App.promoTo : suggested;
  return { fromCk, toCk, students: await loadClassData(App.currentTermId, fromCk) };
}

function View({ fromCk, toCk, students, reload }) {
  const termSelect = useRef(null);

  const promote = async () => {
    const termId = termSelect.current.value;
    if (!students.length) { alert('No pupils to promote.'); return; }
    const termName = App.terms.find((t) => t.id === termId).name;
    if (!confirm(`Promote ${students.length} pupils from ${classLabel(fromCk)} into ${classLabel(toCk)} for ${termName}?`)) return;
    const roster = await loadClassData(termId, toCk);
    let added = 0;
    students.forEach((s) => {
      if (roster.some((d) => d.name.trim().toLowerCase() === s.name.trim().toLowerCase())) return;
      roster.push({ id: uid(), name: s.name, admNo: s.admNo, gender: s.gender, scores: {}, teacherComment: '', headComment: '', attendance: '', conduct: '', homework: '', behaviour: '' });
      added++;
    });
    await saveClassData(termId, toCk);
    await logAction(`Promoted ${added} pupils from ${CLASS_LABEL[fromCk]} to ${CLASS_LABEL[toCk]}`);
    alert(`${added} pupil(s) promoted to ${classLabel(toCk)}.`);
    App.promoTo = null;
    reload();
  };

  return (
    <>
      <div className="page-head"><div><h1>Student Promotion</h1><div className="meta">Move any class roster into any other class, in any term</div></div></div>
      <div className="empty-note">ℹ&nbsp; Promotion copies pupil names and admission numbers only — scores never carry over, so the destination always starts with a clean mark schedule. Pick <b>any</b> source and destination class below (including skipping a grade). Need real sections like &quot;Grade 2A&quot; / &quot;Grade 2B&quot;? Create them first in Settings → Classes → Add custom class, then they&apos;ll appear here too.</div>
      <div className="panel">
        <div className="field-grid">
          <div className="field"><label>Promote from</label>
            <select id="promoFrom" key={fromCk} defaultValue={fromCk} onChange={(e) => { App.currentClass = e.target.value; App.promoTo = null; reload(); }}>
              {ALL_CLASS_ORDER.map((k) => <option key={k} value={k}>{classLabel(k)}</option>)}
            </select>
          </div>
          <div className="field"><label>Promote to</label>
            <select id="promoToSel" key={`${fromCk}>${toCk}`} defaultValue={toCk && toCk !== fromCk ? toCk : ''} onChange={(e) => { App.promoTo = e.target.value; reload(); }}>
              <option value="">— Select destination —</option>
              {ALL_CLASS_ORDER.filter((k) => k !== fromCk).map((k) => <option key={k} value={k}>{classLabel(k)}</option>)}
            </select>
          </div>
          <div className="field"><label>Destination term</label>
            <select id="promoTerm" ref={termSelect}>{App.terms.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          </div>
        </div>
        <div className="panel-sub">{`${students.length} pupils currently in ${classLabel(fromCk)} for ${currentTermName()}.`}</div>
        {toCk
          ? <button className="btn sm" id="runPromotionBtn" onClick={promote}>{`Promote all ${students.length} pupils to ${classLabel(toCk)}`}</button>
          : <div className="empty-note">Choose a destination class above (for Grade 7 finishing pupils with no further class, keep their record via Backup &amp; Restore or Student History instead).</div>}
      </div>
    </>
  );
}

const Promotion = { load, View };
export default Promotion;
