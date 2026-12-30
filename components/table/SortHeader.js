export default function SortHeader({ table, id, value, label, className = '' }) {
  const active = table.state.sortId === id;
  const sort = () => table.update(active
    ? { sortDir: table.state.sortDir === 'asc' ? 'desc' : 'asc' }
    : { sortId: id, sortKey: value, sortDir: 'asc' });
  return (
    <th className={`${className} tbl-sort-th`} style={{ cursor: 'pointer' }} onClick={sort}>
      {label}{active && (table.state.sortDir === 'asc' ? ' ▲' : ' ▼')}
    </th>
  );
}
