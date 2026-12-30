'use client';

import { useEffect } from 'react';
import { LEGACY_SCRIPTS } from '../../lib/legacy-scripts';
import { registerScreens } from '../../lib/screens';
import { screens } from '../screens';

// Loads the existing screens after React has hydrated the shell they write into.
export default function LegacyRuntime({ supabaseConfig }) {
  useEffect(() => {
    if (window.__legacyStarted) return; // React runs effects twice in development
    window.__legacyStarted = true;
    window.__SUPABASE_CONFIG__ = supabaseConfig;

    const load = (src, onload) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = false; // download in parallel, execute in list order
      script.onload = onload || null;
      script.onerror = () => console.error('Could not load ' + src);
      document.body.appendChild(script);
    };

    // React screens must replace the old render functions before the last script boots the app.
    const scripts = LEGACY_SCRIPTS.slice(0, -1);
    const boot = LEGACY_SCRIPTS.at(-1);
    scripts.forEach((src, i) =>
      load(src, i === scripts.length - 1 ? () => { registerScreens(screens); load(boot); } : null));
  }, [supabaseConfig]);

  return null;
}
