export default function Pagination({ table }) {
  const { total, page, totalPages, pageSize } = table.page;
  return (
    <div className="tbl-pagination">
      <span className="tbl-count">{`${total} record(s)`}</span>
      <select className="tbl-pagesize" value={pageSize} onChange={(e) => table.update({ pageSize: +e.target.value, page: 1 })}>
        {[10, 20, 50].map((n) => <option key={n} value={n}>{`${n} / page`}</option>)}
      </select>
      <button className="btn line sm tbl-prev" disabled={page <= 1} onClick={() => table.update({ page: page - 1 })}>← Prev</button>
      <span className="tbl-pageno">{`Page ${page} of ${totalPages}`}</span>
      <button className="btn line sm tbl-next" disabled={page >= totalPages} onClick={() => table.update({ page: page + 1 })}>Next →</button>
    </div>
  );
}
