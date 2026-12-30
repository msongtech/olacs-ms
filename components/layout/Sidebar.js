export default function Sidebar() {
  return (
    <aside className="sidebar" id="sidebar">
      <div className="crest">
        <div className="crest-mark" id="crestMark">HS</div>
        <div className="crest-text">
          <div className="school" id="crestSchool">Handmaid Sisters</div>
          <div className="sub">Our Lady of Annunciation</div>
        </div>
      </div>

      <div className="side-user" id="sideUser" />

      <div className="term-select">
        <label>Academic term</label>
        <select id="termSelect" />
      </div>

      <div id="navGroups" />

      <div className="sidebar-foot" id="sidebarFoot">Developed by SonGwe</div>
      <button className="sec-report-quick-dock-toggle" data-sec-report-quick-dock-toggle="" aria-label="Keep dock visible" aria-pressed="false">&#9776;</button>
    </aside>
  );
}
