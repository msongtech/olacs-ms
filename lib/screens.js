// Bridge between the old router (goPage) and React screens.
// A screen is { load(): Promise<props>, View(props) }. goPage still calls renderX(), and
// that global now mounts the React version into #mainArea.
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

let active = null; // { root, container }
let latest = 0;

function release() {
  if (!active) return;
  const { root } = active;
  active = null;
  queueMicrotask(() => root.unmount());
}

export function registerScreens(screens) {
  const main = document.getElementById('mainArea');
  // Unmount when an unconverted screen overwrites #mainArea.
  new MutationObserver(() => {
    if (active && !active.container.isConnected) release();
  }).observe(main, { childList: true });

  for (const [name, screen] of Object.entries(screens)) {
    const render = async () => {
      const ticket = ++latest;
      const page = App.page;
      const props = await screen.load();
      if (ticket !== latest || App.page !== page) return; // the user has moved on
      release();
      const container = document.createElement('div');
      container.style.display = 'contents'; // keep the original CSS layout
      main.replaceChildren(container);
      const root = createRoot(container);
      active = { root, container };
      flushSync(() => root.render(createElement(screen.View, { ...props, reload: render })));
    };
    window[name] = render;
  }
}
