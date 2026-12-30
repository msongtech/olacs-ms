import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

// Renders into the app's existing modal card.
export default function Modal({ title, subtitle, onClose, children }) {
  const [host, setHost] = useState(null);

  useEffect(() => {
    const backdrop = document.getElementById('modalBackdrop');
    const card = document.getElementById('modalCard');
    const element = document.createElement('div');
    element.style.display = 'contents';
    card.className = 'modal';
    card.replaceChildren(element);
    backdrop.classList.add('open');
    setHost(element);
    // A click on the backdrop closes it from outside React.
    const observer = new MutationObserver(() => { if (!backdrop.classList.contains('open')) onClose(); });
    observer.observe(backdrop, { attributes: true, attributeFilter: ['class'] });
    return () => { observer.disconnect(); backdrop.classList.remove('open'); element.remove(); };
  }, []);

  if (!host) return null;
  return createPortal(
    <>
      <div className="modal-head">
        <div><h3>{title}</h3><div className="sub">{subtitle}</div></div>
        <button className="modal-close" onClick={onClose}>×</button>
      </div>
      <div className="modal-body">{children}</div>
    </>,
    host,
  );
}
