import { useState } from 'react';
import ClassChips from '../../shared/ClassChips';
import { classLabel } from '../../shared/format';
import AddSubject from './AddSubject';
import BulkEdit from './BulkEdit';

async function load() {
  const savedSubjects = await DB.get('classSubjects', null);
  if (savedSubjects && typeof savedSubjects === 'object' && !Array.isArray(savedSubjects)) CLASS_SUBJECTS = savedSubjects;
  const savedSettings = await DB.get('settings', null);
  if (savedSettings && typeof savedSettings === 'object') SETTINGS = savedSettings;
  if (MOCK_ORDER.includes(App.currentClass)) App.currentClass = 'GRADE 1';
  const canEdit = Boolean(App.session) && ['Super Administrator', 'Developer'].includes(App.session.role);
  return { ck: App.currentClass, canEdit };
}

async function editSubject(ck, oldCode) {
  const newCode = prompt('Subject code:', oldCode);
  if (!newCode) return false;
  const fullName = prompt('Full subject name:', subjName(oldCode)) || subjName(oldCode);
  const optional = confirm('Should this subject be OPTIONAL? Click OK for Optional, Cancel for Core.');
  SETTINGS.subjectFullNames = SETTINGS.subjectFullNames || {};
  SETTINGS.subjectTypes = SETTINGS.subjectTypes || {};
  if (newCode !== oldCode) {
    // Renaming the code carries recorded scores forward.
    CLASS_SUBJECTS[ck] = (CLASS_SUBJECTS[ck] || []).map((s) => (s === oldCode ? newCode : s));
    await DB.set('classSubjects', CLASS_SUBJECTS);
    const pupils = await loadClassData(App.currentTermId, ck);
    pupils.forEach((p) => {
      if (p.scores && p.scores[oldCode] !== undefined) {
        p.scores[newCode] = p.scores[oldCode];
        delete p.scores[oldCode];
      }
    });
    await saveClassData(App.currentTermId, ck);
    delete SETTINGS.subjectFullNames[oldCode];
    delete SETTINGS.subjectTypes[oldCode];
  }
  SETTINGS.subjectFullNames[newCode] = fullName;
  SETTINGS.subjectTypes[newCode] = optional ? 'optional' : 'core';
  await DB.set('settings', SETTINGS);
  await logAction(`Edited subject ${oldCode} in ${CLASS_LABEL[ck]}`);
  return true;
}

function View({ ck, canEdit, reload }) {
  const [ticked, setTicked] = useState([]);
  const [bulk, setBulk] = useState(false);
  const subjects = subjectsFor(ck);
  const title = classLabel(ck);

  const remove = async (code) => {
    if (!confirm(`Remove subject ${code} from ${title}? Existing scores for it will be hidden, not deleted.`)) return;
    CLASS_SUBJECTS[ck] = (CLASS_SUBJECTS[ck] || []).filter((s) => s !== code);
    await DB.set('classSubjects', CLASS_SUBJECTS);
    await logAction(`Removed subject ${code} from ${CLASS_LABEL[ck]}`);
    reload();
  };
  const openBulk = () => {
    if (!ticked.length) { alert('Tick one or more subjects first, then click Bulk edit.'); return; }
    setBulk(true);
  };

  return (
    <>
      <ClassChips activeKey={ck} onSelect={reload} />
      <div className="page-head">
        <div><h1>Subjects</h1><div className="meta">{title} subject configuration</div></div>
        {canEdit && <div className="head-actions"><button className="btn line sm" onClick={openBulk}>Bulk edit</button></div>}
      </div>
      <div className="panel">
        <h2>Subjects for {title}</h2>
        <div className="panel-sub">Add or remove subject codes and mark each as Core or Optional. Changes apply to Class Summary, Score Entry, Report Cards, Rankings and Analysis for this class. {canEdit ? '' : 'Editing subjects and classes is restricted to Super Administrator and Developer accounts.'}</div>
        <div className="table-wrap"><table>
          <thead><tr>
            <th className="sn-th">SN</th>
            {canEdit && <th><input type="checkbox" checked={subjects.length > 0 && ticked.length === subjects.length} onChange={(e) => setTicked(e.target.checked ? [...subjects] : [])} /></th>}
            <th className="left">Code</th><th className="left">Full name</th><th>Subject Type</th><th />
          </tr></thead>
          <tbody>
            {subjects.map((code, i) => (
              <tr key={code}>
                <td className="sn-cell">{i + 1}</td>
                {canEdit && <td><input type="checkbox" checked={ticked.includes(code)} onChange={(e) => setTicked(e.target.checked ? [...ticked, code] : ticked.filter((c) => c !== code))} /></td>}
                <td className="name-cell">{code}</td><td className="left">{subjName(code)}</td>
                <td><span className={`badge subj-type-${isOptionalSubject(code) ? 'optional' : 'core'}`}>{isOptionalSubject(code) ? 'Optional' : 'Core'}</span></td>
                <td>{canEdit && (<>
                  <button className="edit-col-btn" onClick={async () => { if (await editSubject(ck, code)) reload(); }}>Edit</button>{' '}
                  <button className="del-col-btn" onClick={() => remove(code)}>Remove</button>
                </>)}</td>
              </tr>
            ))}
            {!subjects.length && <tr><td colSpan={6} style={{ textAlign: 'center', padding: 20, color: 'var(--ink-soft)' }}>No subjects configured for this class yet.</td></tr>}
          </tbody>
        </table></div>
        {canEdit && <AddSubject ck={ck} onDone={reload} />}
      </div>
      {bulk && <BulkEdit ck={ck} codes={ticked} onClose={() => setBulk(false)} onDone={() => { setBulk(false); reload(); }} />}
    </>
  );
}

const Subjects = { load, View };
export default Subjects;
