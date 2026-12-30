/* Database rows <-> Excel sheets. One sheet per table, so a backup can be edited and restored. */
(function (root) {
  const NUMERIC = { students: ['ord'], teachers: ['ord'], scores: ['score'], attendance: [], deleted_students: ['id'] };
  const JSON_COLS = ['value', 'other', 'pupil', 'scores', 'attendance'];
  const pad = n => String(n).padStart(2, '0');
  function toWorkbook(XLSX, tables) {
    const wb = XLSX.utils.book_new(), long = [['ref', 'part', 'text']];
    let refs = 0;
    const cell = v => {
      if (typeof v !== 'string' || v.length <= 32000) return v;
      const ref = ++refs;
      for (let i = 0; i * 32000 < v.length; i++) long.push([ref, i, v.slice(i * 32000, (i + 1) * 32000)]);
      return 'long:' + ref;
    };
    for (const [table, rows] of Object.entries(tables)) {
      const flat = rows.map(row => {
        const out = {};
        for (const [k, v] of Object.entries(row)) {
          if (k === 'data') for (const [f, x] of Object.entries(v || {})) {
            const plain = typeof x === 'number' || typeof x === 'boolean' || (typeof x === 'string' && x !== '' && !/^(json|long):/.test(x));
            out['data.' + f] = cell(plain ? x : 'json:' + JSON.stringify(x));
          } else if (v !== null && v !== undefined) {
            if (JSON_COLS.includes(k)) out[k] = cell('json:' + JSON.stringify(v));
            else if ((NUMERIC[table] || []).includes(k)) out[k] = Number(v);
            else out[k] = cell(v === '' || /^(json|long):/.test(v) ? 'json:' + JSON.stringify(v) : String(v));
          }
        }
        return out;
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(flat), table);
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(long), 'long_values');
    return wb;
  }
  function fromWorkbook(XLSX, wb) {
    const long = {};
    for (const r of XLSX.utils.sheet_to_json(wb.Sheets.long_values || {})) (long[r.ref] ||= [])[r.part] = r.text;
    const read = v => {
      if (v instanceof Date) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
      if (typeof v !== 'string') return v;
      if (v.startsWith('long:')) v = long[v.slice(5)].join('');
      return v.startsWith('json:') ? JSON.parse(v.slice(5)) : v;
    };
    const tables = {};
    for (const table of wb.SheetNames.filter(n => n !== 'long_values')) {
      const headers = (XLSX.utils.sheet_to_json(wb.Sheets[table], { header: 1 })[0] || []);
      tables[table] = XLSX.utils.sheet_to_json(wb.Sheets[table]).map(line => {
        const row = {}, data = {};
        for (const h of headers) {
          const v = read(line[h]);
          if (h.startsWith('data.')) { if (line[h] !== undefined) data[h.slice(5)] = v; }
          else if (v === undefined || v === null) row[h] = null;
          else if ((NUMERIC[table] || []).includes(h) || h === 'pupil_index') row[h] = Number(v);
          else row[h] = JSON_COLS.includes(h) ? v : String(v);
        }
        if (!['scores', 'attendance', 'app_settings', 'deleted_students'].includes(table)) row.data = data;
        if (table === 'attendance') { row.status ||= ''; row.row_key ||= ''; }
        return row;
      });
    }
    return tables;
  }
  const api = { toWorkbook, fromWorkbook };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.BackupFormat = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
