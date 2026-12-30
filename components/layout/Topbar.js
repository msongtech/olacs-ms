export default function Topbar() {
  return (
    <div className="topbar2">
      <button className="nav-back" id="appBackBtn" title="Go back to previous app view" disabled>&larr;</button>
      <button className="hamburger" id="hamburgerBtn">&#9776;</button>
      <div className="crumb">Handmaid Sisters &middot; <b id="crumbPage">Dashboard</b></div>
      <div className="search-wrap2">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#6B5C56" strokeWidth="2.6"><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
        <input type="text" id="globalSearch" placeholder="Search pupils, ID or features…" autoComplete="off" />
      </div>
      <div className="topbar-profile" id="topbarProfile" />
    </div>
  );
}
