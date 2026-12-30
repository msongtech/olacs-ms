import Splash from '../components/layout/Splash';
import LoginScreen from '../components/auth/LoginScreen';
import AppShell from '../components/layout/AppShell';
import Overlays from '../components/ui/Overlays';
import LegacyRuntime from '../components/runtime/LegacyRuntime';
import { supabaseConfig } from '../lib/supabase/config';

export default function Page() {
  return (
    <>
      <Splash />
      <LoginScreen />
      <AppShell />
      <Overlays />
      <LegacyRuntime supabaseConfig={supabaseConfig} />
    </>
  );
}
