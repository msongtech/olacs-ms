import Sidebar from './Sidebar';
import Topbar from './Topbar';

export default function AppShell() {
  return (
    <div id="appShell" className="shell" style={{ display: 'none' }}>
      <Sidebar />
      <div className="contentcol">
        <Topbar />
        <div className="main" id="mainArea">
          <div style={{ textAlign: 'center', padding: 60, color: 'var(--ink-soft)' }}>Loading&hellip;</div>
        </div>
      </div>
    </div>
  );
}
