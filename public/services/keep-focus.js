/* Many screens redraw while you type, which removes the box you are typing in.
   This finds the redrawn box and puts the text, focus and cursor back. */
(function () {
  let typing = null;
  const isText = el => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && ['text', 'search', 'tel', 'email', ''].includes(el.getAttribute('type') || '')));
  function selectorFor(el) {
    if (el.id) return '#' + CSS.escape(el.id);
    const attrs = [...el.attributes].filter(a => a.name === 'name' || a.name === 'placeholder' || a.name.startsWith('data-'));
    return attrs.length ? el.tagName.toLowerCase() + attrs.map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join('') : null;
  }
  function remember(e) {
    const el = e.target;
    if (!e.isTrusted || !isText(el)) return;
    typing = { el, selector: selectorFor(el), value: el.value, start: el.selectionStart, end: el.selectionEnd, at: Date.now() };
  }
  document.addEventListener('input', remember, true);
  // Clicking or tabbing elsewhere means the person has finished with the box.
  document.addEventListener('pointerdown', () => { typing = null; }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Tab' || e.key === 'Enter' || e.key === 'Escape') typing = null; }, true);
  new MutationObserver(() => {
    if (!typing || !typing.selector || typing.el.isConnected || Date.now() - typing.at > 4000) return;
    const next = document.querySelector(typing.selector);
    if (!next) return; // still redrawing
    const changed = next.value !== typing.value;
    typing.el = next;
    next.value = typing.value;
    next.focus({ preventScroll: true });
    try { next.setSelectionRange(typing.start, typing.end); } catch (e) { /* input type without a cursor */ }
    if (changed) next.dispatchEvent(new Event('input', { bubbles: true })); // letters typed during the redraw
  }).observe(document.documentElement, { childList: true, subtree: true });
})();

/* Remembers where the user is (field, cursor and table scrolling) across a redraw. */
window.KeepPlace = (function () {
  let focusValue = null;
  const main = () => document.getElementById('mainArea');
  document.addEventListener('focusin', e => { focusValue = e.target.value; }, true);
  document.addEventListener('change', e => { if (e.target === document.activeElement) focusValue = e.target.value; }, true);
  function path(el) {
    const parts = [];
    for (; el && el !== main(); el = el.parentElement) parts.unshift([...el.parentElement.children].indexOf(el));
    return parts;
  }
  const find = parts => parts.reduce((el, i) => el && el.children[i], main());
  return {
    typing() {
      const el = document.activeElement;
      return !!el && /^(INPUT|TEXTAREA)$/.test(el.tagName) && focusValue !== null && el.value !== focusValue;
    },
    capture() {
      const root = main();
      if (!root) return null;
      const scrolls = [...root.querySelectorAll('*')].filter(el => el.scrollLeft || el.scrollTop).map(el => ({ p: path(el), x: el.scrollLeft, y: el.scrollTop }));
      const el = document.activeElement;
      const data = el && root.contains(el) ? [...el.attributes].filter(a => a.name.startsWith('data-')).map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join('') : '';
      const focus = el && root.contains(el) ? { id: el.id, data: data && el.tagName.toLowerCase() + data, p: path(el) } : null;
      return { scrolls, focus, x: window.scrollX, y: window.scrollY };
    },
    restore(place) {
      if (!place) return;
      const f = place.focus;
      const el = f && ((f.id && document.getElementById(f.id)) || (f.data && main().querySelector(f.data)) || find(f.p));
      if (el && el.focus) { el.focus({ preventScroll: true }); focusValue = el.value; }
      for (const s of place.scrolls) { const box = find(s.p); if (box) { box.scrollLeft = s.x; box.scrollTop = s.y; } }
      window.scrollTo(place.x, place.y);
    }
  };
})();
