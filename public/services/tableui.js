/* =====================================================================================
   TABLEUI — shared search / column-filter / sort / pagination / frozen-column helpers,
   used across Enrollment, Score Entry, Class Summary, Reports, Report Cards, Rankings
   and Student History so every table in the system behaves consistently (spec §16).

   Usage pattern (each module keeps its own render/repaint function — TABLEUI just
   supplies markup + pure filter/sort/paginate helpers + event wiring):

     const st = TableUI.state('enrollRoll', {pageSize:10});
     const rows = TableUI.filterSort(allRows, st, {searchFields:['name','admNo']});
     const page = TableUI.paginate(rows, st);
     main.innerHTML = `... ${TableUI.toolbarHtml('enrollRoll', {placeholder:'Search pupils…'})} ...`;
     TableUI.wire('enrollRoll', renderEnrollment);

   The search box keeps focus/cursor position across re-renders (re-render happens
   synchronously inside the same keystroke, then focus + selection are restored), so
   continuous typing never gets interrupted — spec §1.2 "no loss of focus while typing".
===================================================================================== */
const TableUI = (function(){
  const _state = {};
  const _fnRegistry = {}; // tableId -> { synthKey -> function } for function-based sort keys

  function state(tableId, defaults){
    if(!_state[tableId]) _state[tableId] = Object.assign({ search:'', sortKey:null, sortDir:'asc', page:1, pageSize:10, filters:{} }, defaults||{});
    return _state[tableId];
  }
  function resetState(tableId){ delete _state[tableId]; }

  function filterSort(rows, st, opts){
    opts = opts || {};
    let out = rows;
    if(st.search && opts.searchFields && opts.searchFields.length){
      const q = st.search.toLowerCase();
      out = out.filter(r=> opts.searchFields.some(f=> String((typeof f==='function'? f(r) : r[f]) ?? '').toLowerCase().includes(q)));
    }
    Object.keys(st.filters||{}).forEach(key=>{
      const val = st.filters[key];
      if(val!==undefined && val!==null && val!=='') out = out.filter(r=> String(r[key]) === String(val));
    });
    if(st.sortKey){
      out = out.slice().sort((a,b)=>{
        let av = typeof st.sortKey==='function' ? st.sortKey(a) : a[st.sortKey];
        let bv = typeof st.sortKey==='function' ? st.sortKey(b) : b[st.sortKey];
        if(av===undefined||av===null) av = '';
        if(bv===undefined||bv===null) bv = '';
        if(typeof av==='string') av = av.toLowerCase();
        if(typeof bv==='string') bv = bv.toLowerCase();
        if(av<bv) return st.sortDir==='asc'? -1:1;
        if(av>bv) return st.sortDir==='asc'? 1:-1;
        return 0;
      });
    }
    return out;
  }

  function paginate(rows, st){
    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total/st.pageSize));
    if(st.page > totalPages) st.page = totalPages;
    if(st.page < 1) st.page = 1;
    const start = (st.page-1)*st.pageSize;
    return { pageRows: rows.slice(start, start+st.pageSize), total, totalPages, page: st.page, pageSize: st.pageSize };
  }

  function serial(pageInfo, rowOffset){
    return ((pageInfo.page-1)*pageInfo.pageSize) + rowOffset + 1;
  }

  function escapeFilterHtml(value){
    return String(value ?? '').replace(/[&<>"']/g, ch=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
  }

  function toolbarHtml(tableId, opts){
    opts = opts || {};
    const st = state(tableId);
    return `<div class="tbl-toolbar" data-tid="${tableId}">
      <div class="tbl-search-wrap">
        <input type="text" class="tbl-search" data-tid="${tableId}" placeholder="${escAttr(opts.placeholder||'Search…')}" value="${escAttr(st.search)}">
      </div>
      ${(opts.filterOptions||[]).map(f=>`
        <select class="tbl-filter" data-tid="${tableId}" data-key="${f.key}">
          <option value="">${escapeFilterHtml(f.label)}</option>
          ${f.options.map(o=>{
            const value = o && typeof o==='object' ? o.value : o;
            const label = o && typeof o==='object' ? o.label : o;
            return `<option value="${escapeFilterHtml(value)}" ${String(st.filters[f.key]||'')===String(value)?'selected':''}>${escapeFilterHtml(label)}</option>`;
          }).join('')}
        </select>`).join('')}
      ${opts.extraHtml||''}
    </div>`;
  }

  function paginationHtml(tableId, pageInfo){
    return `<div class="tbl-pagination" data-tid="${tableId}">
      <span class="tbl-count">${pageInfo.total} record(s)</span>
      <select class="tbl-pagesize" data-tid="${tableId}">
        ${[10,20,50].map(n=>`<option value="${n}" ${pageInfo.pageSize===n?'selected':''}>${n} / page</option>`).join('')}
      </select>
      <button class="btn line sm tbl-prev" data-tid="${tableId}" ${pageInfo.page<=1?'disabled':''}>&larr; Prev</button>
      <span class="tbl-pageno">Page ${pageInfo.page} of ${pageInfo.totalPages}</span>
      <button class="btn line sm tbl-next" data-tid="${tableId}" ${pageInfo.page>=pageInfo.totalPages?'disabled':''}>Next &rarr;</button>
    </div>`;
  }

  function sortTh(tableId, key, label, opts){
    const st = state(tableId);
    let sortKeyAttr = key;
    if(typeof key === 'function'){
      // Function sort keys can't be serialized into an HTML attribute directly — register
      // the function under a stable synthetic id (derived from the table+label) and put
      // that id in the DOM instead; wire() resolves it back to the real function on click.
      _fnRegistry[tableId] = _fnRegistry[tableId] || {};
      sortKeyAttr = '_fn_' + String(label).toLowerCase().replace(/[^a-z0-9]+/g,'_');
      _fnRegistry[tableId][sortKeyAttr] = key;
    }
    const isActive = st.sortKey===key || st.sortKey===sortKeyAttr || (typeof st.sortKey==='function' && typeof key==='function' && st.sortKey.toString()===key.toString());
    const arrow = isActive ? (st.sortDir==='asc'?' &#9650;':' &#9660;') : '';
    return `<th class="${(opts&&opts.cls)||''} tbl-sort-th" data-tid="${tableId}" data-sortkey="${escAttr(sortKeyAttr)}" style="cursor:pointer;">${label}${arrow}</th>`;
  }

  function wire(tableId, rerender, opts){
    opts = opts || {};
    document.querySelectorAll(`.tbl-search[data-tid="${tableId}"]`).forEach(el=>{
      el.oninput = ()=>{
        const st = state(tableId);
        st.search = el.value;
        st.page = 1;
        st.searchSelectionStart = el.selectionStart;
        st.searchSelectionEnd = el.selectionEnd;
        const wasFocused = document.activeElement === el;
        Promise.resolve(rerender()).then(()=>{
          if(!wasFocused) return;
          const active = document.activeElement;
          if(active && active !== document.body && active !== el) return;
          const el2 = document.querySelector(`.tbl-search[data-tid="${tableId}"]`);
          if(el2){
            el2.focus();
            try{ el2.setSelectionRange(st.searchSelectionStart, st.searchSelectionEnd); }catch(e){}
          }
        });
      };
    });
    document.querySelectorAll(`.tbl-filter[data-tid="${tableId}"]`).forEach(el=>{
      el.onchange = ()=>{ const st = state(tableId); st.filters[el.dataset.key] = el.value; st.page = 1; rerender(); };
    });
    document.querySelectorAll(`.tbl-sort-th[data-tid="${tableId}"]`).forEach(el=>{
      el.onclick = ()=>{
        const st = state(tableId); const rawKey = el.dataset.sortkey;
        const key = (_fnRegistry[tableId] && _fnRegistry[tableId][rawKey]) || rawKey;
        const isSameCol = st.sortKey===key || (typeof st.sortKey==='function' && typeof key==='function' && st.sortKey.toString()===key.toString());
        if(isSameCol) st.sortDir = st.sortDir==='asc'?'desc':'asc'; else { st.sortKey=key; st.sortDir='asc'; }
        rerender();
      };
    });
    document.querySelectorAll(`.tbl-pagesize[data-tid="${tableId}"]`).forEach(el=>{
      el.onchange = ()=>{ const st = state(tableId); st.pageSize = +el.value; st.page = 1; rerender(); };
    });
    document.querySelectorAll(`.tbl-prev[data-tid="${tableId}"]`).forEach(el=>{
      el.onclick = ()=>{ const st = state(tableId); if(st.page>1){ st.page--; rerender(); } };
    });
    document.querySelectorAll(`.tbl-next[data-tid="${tableId}"]`).forEach(el=>{
      el.onclick = ()=>{ const st = state(tableId); st.page++; rerender(); };
    });
    if(opts.freezeCheckboxId){
      const cb = document.getElementById(opts.freezeCheckboxId);
      if(cb) cb.onchange = ()=>{ state(tableId).freezeName = cb.checked; rerender(); };
    }
  }

  return { state, resetState, filterSort, paginate, serial, toolbarHtml, paginationHtml, sortTh, wire };
})();
