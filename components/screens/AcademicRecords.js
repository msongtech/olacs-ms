async function load() {
  return { terms: [...App.terms], currentTermId: App.currentTermId };
}

function View({ terms, currentTermId, reload }) {
  const switchTo = async (id) => {
    App.currentTermId = id;
    await DB.set('db:meta', { terms: App.terms, currentTermId: id });
    buildSidebar();
    reload();
  };
  return (
    <>
      <div className="page-head">
        <div><h1>Academic Records</h1><div className="meta">Manage academic terms. Each term keeps its own pupils, scores, comments and report cards.</div></div>
        <div className="head-actions"><button className="btn sm" id="arAddTerm" onClick={() => addTerm()}>+ Add new term</button></div>
      </div>
      <div className="panel">
        <h2>Terms</h2>
        <div className="table-wrap"><table>
          <thead><tr><th className="sn-th">SN</th><th className="left">Term name</th><th>Created</th><th>Status</th><th /></tr></thead>
          <tbody>
            {terms.map((t, i) => (
              <tr key={t.id}>
                <td className="sn-cell">{i + 1}</td>
                <td className="name-cell">{t.name}</td>
                <td className="num">{new Date(t.createdAt).toLocaleDateString()}</td>
                <td>{t.id === currentTermId ? <span className="badge grade-A">Active</span> : <span className="badge grade-dash">Archived</span>}</td>
                <td>{t.id !== currentTermId && <button className="edit-col-btn" data-switch={t.id} onClick={() => switchTo(t.id)}>Switch to</button>}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
      <div className="empty-note">💡&nbsp; Switching terms never edits or deletes another term&apos;s data — each is stored completely separately.</div>
    </>
  );
}

const AcademicRecords = { load, View };
export default AcademicRecords;
