import { useState } from 'react';

const field = { padding: '8px 10px', border: '1px solid var(--line)', borderRadius: 8 };

export default function AddSubject({ ck, onDone }) {
  const [code, setCode] = useState('');
  const [type, setType] = useState('core');
  const [allClasses, setAllClasses] = useState(false);

  const add = async () => {
    const subject = code.trim();
    if (!subject) return;
    const latest = await DB.get('classSubjects', null);
    const source = latest && typeof latest === 'object' && !Array.isArray(latest) ? latest : CLASS_SUBJECTS;
    const updated = {};
    Object.entries(source || {}).forEach(([key, list]) => { updated[key] = Array.isArray(list) ? list.slice() : []; });
    CLASS_ORDER.forEach((key) => {
      if (!Array.isArray(updated[key])) updated[key] = (CLASS_SUBJECTS[key] || DEFAULT_CLASS_SUBJECTS[key] || []).slice();
    });
    const targets = allClasses ? academicClassKeys() : [ck];
    const changed = targets.filter((key) => {
      const list = updated[key] || (updated[key] = []);
      if (list.some((s) => String(s).trim().toLowerCase() === subject.toLowerCase())) return false;
      list.push(subject);
      return true;
    });
    if (!changed.length) { alert(`Subject ${subject} is already configured for the selected grade${targets.length === 1 ? '' : 's'}.`); return; }

    CLASS_SUBJECTS = updated;
    const settings = await DB.get('settings', null);
    if (settings && typeof settings === 'object') SETTINGS = settings;
    SETTINGS.subjectTypes = SETTINGS.subjectTypes || {};
    SETTINGS.subjectTypes[subject] = type;
    await DB.set('classSubjects', CLASS_SUBJECTS);
    await DB.set('settings', SETTINGS);
    if (!(await FB.push())) {
      alert('Supabase did not confirm the subject save. Check the connection banner and try again before leaving this page.');
      onDone();
      return;
    }
    const target = changed.length === 1 ? CLASS_LABEL[changed[0]] : `${changed.length} active grades/classes`;
    await logAction(`Added subject ${subject} (${type}) to ${target}`);
    setCode('');
    onDone();
  };

  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 12 }}>
      <input type="text" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Subject code, e.g. MUS" style={{ ...field, flex: 1, maxWidth: 220 }} />
      <select value={type} onChange={(e) => setType(e.target.value)} style={field}>
        <option value="core">Core Subject</option><option value="optional">Optional Subject</option>
      </select>
      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
        <input type="checkbox" checked={allClasses} onChange={(e) => setAllClasses(e.target.checked)} /> Add to all active grades/classes
      </label>
      <button className="btn sm" onClick={add}>+ Add subject</button>
    </div>
  );
}
