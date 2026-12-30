import { useState } from 'react';
import Modal from '../shared/Modal';
import SearchBar from '../table/SearchBar';
import SortHeader from '../table/SortHeader';
import Pagination from '../table/Pagination';
import { useTable } from '../table/useTable';
import { classLabel } from '../shared/format';

const RELATIONSHIPS = ['Guardian', 'Mother', 'Father', 'Grandparent', 'Sibling', 'Other'];
const pupilClass = (ck) => (CLASS_LABEL[ck] ? classLabel(ck) : ck);

async function load() {
  return { parents: await DB.get('parentsRegistry', {}) };
}

function EditParent({ parents, id, onClose, onSaved }) {
  const parent = parents[id];
  const linked = parent.linkedPupils || [];
  const [form, setForm] = useState({
    name: parent.name || '', phone: parent.phone || '', address: parent.address || '',
    relationship: parent.relationship || 'Guardian',
  });
  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const save = async () => {
    Object.assign(parent, { name: form.name.trim(), phone: form.phone.trim(), address: form.address.trim(), relationship: form.relationship });
    await DB.set('parentsRegistry', parents);
    await logAction(`Updated parent record for ${parent.name}`);
    onSaved();
  };

  return (
    <Modal title={parent.name || 'Parent record'} subtitle={`${linked.length} linked pupil(s)`} onClose={onClose}>
      <div className="field-grid">
        <div className="field"><label>Name</label><input value={form.name} onChange={set('name')} /></div>
        <div className="field"><label>Phone</label><input value={form.phone} onChange={set('phone')} /></div>
        <div className="field"><label>Relationship</label>
          <select value={form.relationship} onChange={set('relationship')}>{RELATIONSHIPS.map((r) => <option key={r}>{r}</option>)}</select>
        </div>
      </div>
      <div className="field" style={{ margin: '14px 0' }}><label>Address</label><input value={form.address} onChange={set('address')} /></div>
      <div className="panel-sub">Linked pupils</div>
      <div className="table-wrap"><table>
        <thead><tr><th className="sn-th">SN</th><th className="left">Pupil</th><th>Class</th><th>Admission No.</th></tr></thead>
        <tbody>
          {linked.map((l, i) => (
            <tr key={i}><td className="sn-cell">{i + 1}</td><td className="left">{l.pupilName}</td><td className="num">{l.className ? pupilClass(l.className) : '—'}</td><td className="num">{l.admNo || '—'}</td></tr>
          ))}
          {!linked.length && <tr><td colSpan={4} style={{ textAlign: 'center', padding: 12, color: 'var(--ink-soft)' }}>No pupils linked.</td></tr>}
        </tbody>
      </table></div>
      <div className="empty-note">ℹ&nbsp; Pupil links are managed automatically from Enrollment. Editing name/phone/address here does not change what&apos;s stored on the pupil&apos;s own enrollment record.</div>
      <div className="modal-actions">
        <button className="btn line sm" onClick={onClose}>Cancel</button>
        <button className="btn sm" onClick={save}>Save</button>
      </div>
    </Modal>
  );
}

function View({ parents, reload }) {
  const [editing, setEditing] = useState(null);
  const rows = Object.values(parents).map((p) => ({ p, key: parentDedupeKey(p.name, p.phone) }));
  const table = useTable('parentsTable', rows, [(x) => x.p.name, (x) => x.p.phone, (x) => (x.p.linkedPupils || []).map((l) => l.pupilName).join(' ')]);

  return (
    <>
      <div className="page-head"><div><h1>Parent Records</h1><div className="meta">{`${rows.length} unique parent/guardian record(s), auto-synced from Enrollment`}</div></div></div>
      <div className="panel">
        <SearchBar table={table} placeholder="Search parent name, phone, or pupil…" />
        <div className="table-wrap freeze-col"><table>
          <thead><tr>
            <th className="sn-th">SN</th>
            <SortHeader table={table} id="name" value={(x) => x.p.name} label="Name" className="left freeze-name" />
            <th>Phone</th><th className="left">Address</th><th>Relationship</th><th className="left">Linked pupil(s)</th><th />
          </tr></thead>
          <tbody>
            {table.page.pageRows.map(({ p, key }, i) => (
              <tr key={key}>
                <td className="sn-cell">{TableUI.serial(table.page, i)}</td>
                <td className="name-cell freeze-name">{p.name || '—'}</td>
                <td className="num">{p.phone || '—'}</td>
                <td className="left">{p.address || '—'}</td>
                <td className="num">{p.relationship || 'Guardian'}</td>
                <td className="left" style={{ fontSize: 11 }}>{(p.linkedPupils || []).map((l) => `${l.pupilName}${l.className ? ` (${pupilClass(l.className)})` : ''}`).join(', ') || '—'}</td>
                <td><button className="edit-col-btn" onClick={() => setEditing(key)}>Edit</button></td>
              </tr>
            ))}
            {!table.page.pageRows.length && <tr><td colSpan={7} style={{ textAlign: 'center', padding: 20, color: 'var(--ink-soft)' }}>No parent records yet — they&apos;ll appear automatically once guardian details are entered in Enrollment.</td></tr>}
          </tbody>
        </table></div>
        <Pagination table={table} />
      </div>
      {editing && parents[editing] && (
        <EditParent parents={parents} id={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
      )}
    </>
  );
}

const Parents = { load, View };
export default Parents;
