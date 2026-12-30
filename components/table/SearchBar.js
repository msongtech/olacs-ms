export default function SearchBar({ table, placeholder }) {
  return (
    <div className="tbl-toolbar">
      <div className="tbl-search-wrap">
        <input type="text" className="tbl-search" placeholder={placeholder} value={table.state.search}
          onChange={(e) => table.update({ search: e.target.value, page: 1 })} />
      </div>
    </div>
  );
}
