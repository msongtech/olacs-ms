import { useState } from 'react';
import Modal from '../../shared/Modal';

export default function BulkEdit({ ck, codes, onClose, onDone }) {
  const [type, setType] = useState('');

  const apply = async () => {
    if (type) {
      SETTINGS.subjectTypes = SETTINGS.subjectTypes || {};
      codes.forEach((c) => { SETTINGS.subjectTypes[c] = type; });
      await DB.set('settings', SETTINGS);
      await logAction(`Bulk set ${codes.length} subject(s) to ${type} in ${CLASS_LABEL[ck]}`);
    }
    onDone();
  };

  return (
    <Modal title="Bulk edit subjects" subtitle={`${codes.length} subject(s) selected: ${codes.join(', ')}`} onClose={onClose}>
      <div className="field" style={{ marginBottom: 14 }}><label>Set Subject Type for all selected</label>
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">— no change —</option><option value="core">Core Subject</option><option value="optional">Optional Subject</option>
        </select>
      </div>
      <div className="modal-actions">
        <button className="btn line sm" onClick={onClose}>Cancel</button>
        <button className="btn sm" onClick={apply}>{`Apply to ${codes.length} subject(s)`}</button>
      </div>
    </Modal>
  );
}
