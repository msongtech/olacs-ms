import { useState } from 'react';

const POSTERS = ['Developer', 'Super Administrator', 'Administrator', 'Head Teacher'];

async function load() {
  return { notes: await DB.get('notifications', []), canPost: Boolean(App.session) && POSTERS.includes(App.session.role) };
}

function View({ notes, canPost, reload }) {
  const [text, setText] = useState('');
  const post = async () => {
    if (!text.trim()) return;
    notes.unshift({ text: text.trim(), ts: Date.now(), author: App.session.name });
    await DB.set('notifications', notes);
    await logAction('Posted a notification');
    reload();
  };
  return (
    <>
      <div className="page-head"><div><h1>Notifications</h1><div className="meta">In-app announcement board</div></div></div>
      <div className="empty-note">ℹ&nbsp; This is an in-app board only — there&apos;s no email/SMS provider connected, so nothing is sent off this device. Anyone using this system will see posts here next time they open Notifications.</div>
      {canPost && (
        <div className="panel">
          <h2>Post an announcement</h2>
          <textarea id="noteText" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write an announcement for staff…"
            style={{ width: '100%', minHeight: 70, padding: 10, border: '1px solid var(--line)', borderRadius: 8 }} />
          <div className="modal-actions"><button className="btn sm" id="postNoteBtn" onClick={post}>Post</button></div>
        </div>
      )}
      <div className="panel">
        {notes.length ? notes.map((n, i) => (
          <div className="log-row" key={i}>
            <div className="t">{new Date(n.ts).toLocaleString()}</div>
            <div>{n.text} <span style={{ color: 'var(--ink-soft)' }}>— {n.author}</span></div>
          </div>
        )) : <div className="empty-note">No announcements yet.</div>}
      </div>
    </>
  );
}

const Notifications = { load, View };
export default Notifications;
