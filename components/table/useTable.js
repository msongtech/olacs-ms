import { useState } from 'react';

// Search, sort and paging. State lives in TableUI so it survives moving between pages.
export function useTable(id, rows, searchFields, defaults = { pageSize: 20 }) {
  const state = TableUI.state(id, defaults);
  const [, setVersion] = useState(0);
  const update = (changes) => { Object.assign(state, changes); setVersion((v) => v + 1); };

  const filtered = TableUI.filterSort(rows, state, { searchFields });
  const page = TableUI.paginate(filtered, state);
  return { state, update, filtered, page };
}
