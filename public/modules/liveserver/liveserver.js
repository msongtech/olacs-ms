let liveServerInterval = null;
async function renderLiveServer(){
  const main = document.getElementById('mainArea');
  if(liveServerInterval) clearInterval(liveServerInterval);
  App.sessionStart = App.sessionStart || Date.now();
  App.lastActivity = Date.now();
  const visits = App.moduleVisitCount || {};
  const timeSpent = App.moduleTimeSpent || {};
  const visitEntries = Object.entries(visits).sort((a,b)=>b[1]-a[1]).slice(0,8);
  const timeEntries = Object.entries(timeSpent).sort((a,b)=>b[1]-a[1]).slice(0,8);

  const presenceEntries = Object.entries(FirebasePresence.snapshot || {});
  const onlineCount = presenceEntries.filter(([,p])=>p.online).length;
  const hideCurrentDeveloper = String(App.session && App.session.role || '').trim().toLowerCase() === 'developer';
  const presence = presenceEntries
    .filter(([uid])=>!(hideCurrentDeveloper && uid === App.session.uid))
    .map(([,p])=>p)
    .sort((a,b)=> (b.online?1:0)-(a.online?1:0) || (b.lastActivity||0)-(a.lastActivity||0));

  main.innerHTML = `
    <div class="page-head"><div><h1>Live Server</h1><div class="meta">Real-time user monitoring, powered by Supabase Presence</div></div></div>
    ${FirebasePresence.connected ? '' : `<div class="empty-note">&#9888;&nbsp; Connecting to Supabase&hellip; if this message doesn't clear, check your internet connection. Until connected, only this browser's session is shown below.</div>`}
    <div class="stat-grid">
      <div class="stat-card"><div class="label">Signed in as</div><div class="value" style="font-size:16px;">${App.session.name}</div></div>
      <div class="stat-card"><div class="label">Role</div><div class="value" style="font-size:16px;">${App.session.role}</div></div>
      <div class="stat-card"><div class="label">Currently online</div><div class="value">${onlineCount}<small> user(s)</small></div></div>
      <div class="stat-card"><div class="label">Status</div><div class="value" style="font-size:16px;color:var(--good);">&#9679; Online</div></div>
    </div>

    <div class="panel">
      <h2>Currently logged-in users</h2>
      <div class="panel-sub">Updates in real time across every device signed into this system &mdash; no page refresh needed.</div>
      <div class="table-wrap"><table>
        <thead><tr><th class="sn-th">SN</th><th class="left">Name</th><th>Role</th><th>Status</th><th>Login Time</th><th>Last Activity</th><th>Current Module</th><th>Session Duration</th><th>Device</th></tr></thead>
        <tbody>${presence.length? presence.map(p=>{
          const loginMs = typeof p.loginTime==='number'? p.loginTime : null;
          const lastMs = typeof p.lastActivity==='number'? p.lastActivity : null;
          const durSecs = loginMs? Math.max(0, Math.floor((Date.now()-loginMs)/1000)) : null;
          return `<tr>
            <td class="sn-cell">${presence.indexOf(p)+1}</td><td class="left">${p.name||'—'}</td><td>${p.role||'—'}</td>
            <td><span class="badge grade-${p.online?'A':'dash'}">${p.online?'Online':'Offline'}</span></td>
            <td class="num">${loginMs? new Date(loginMs).toLocaleTimeString():'—'}</td>
            <td class="num">${lastMs? new Date(lastMs).toLocaleTimeString():'—'}</td>
            <td class="num">${PAGE_TITLE[p.currentPage]||p.currentPage||'—'}</td>
            <td class="num">${durSecs!==null? `${Math.floor(durSecs/60)}m ${durSecs%60}s` : '—'}</td>
            <td class="num">${p.device||'—'}</td>
          </tr>`;
        }).join('') : `<tr><td colspan="9" style="text-align:center;padding:20px;color:var(--ink-soft);">No presence data yet &mdash; waiting for Supabase to connect.</td></tr>`}</tbody>
      </table></div>
    </div>

    <div class="panel"><h2>This session</h2>
    <div class="table-wrap"><table>
      <tbody>
        <tr><td class="name-cell">Login time</td><td class="num">${new Date(App.sessionStart).toLocaleTimeString()}</td></tr>
        <tr><td class="name-cell">Session duration</td><td class="num" id="liveDuration">0m 0s</td></tr>
        <tr><td class="name-cell">Last activity</td><td class="num" id="liveLastActivity">just now</td></tr>
      </tbody>
    </table></div></div>
    ${visitEntries.length ? `<div class="charts-row">
      <div class="panel"><h2>Modules visited this session</h2><div class="panel-sub">Number of times each module was opened.</div><div class="chart-box"><canvas id="chLiveVisits"></canvas></div></div>
      <div class="panel"><h2>Time spent by module</h2><div class="panel-sub">Approximate seconds spent per module, this session.</div><div class="chart-box"><canvas id="chLiveTime"></canvas></div></div>
    </div>` : `<div class="empty-note">Visit a few more modules to see your session activity summarized here.</div>`}
  `;
  liveServerInterval = setInterval(()=>{
    const durEl = document.getElementById('liveDuration');
    if(!durEl){ clearInterval(liveServerInterval); return; }
    const secs = Math.floor((Date.now()-App.sessionStart)/1000);
    durEl.textContent = `${Math.floor(secs/60)}m ${secs%60}s`;
    const idleSecs = Math.floor((Date.now()-App.lastActivity)/1000);
    document.getElementById('liveLastActivity').textContent = idleSecs<5 ? 'just now' : `${idleSecs}s ago`;
  }, 1000);

  if(visitEntries.length){
    new Chart(document.getElementById('chLiveVisits'), {
      type:'doughnut', data:{ labels: visitEntries.map(([k])=>PAGE_TITLE[k]||k), datasets:[{ data: visitEntries.map(([,v])=>v),
        backgroundColor:['#6E1F2B','#B9902E','#3F6B4A','#4A6FA5','#9C3B3B','#7C5CBF','#2E8C8C','#C97B3B'], borderWidth:2, borderColor:'#FFFDF8' }]},
      options:{responsive:true, maintainAspectRatio:false, cutout:'58%', plugins:{legend:{position:'bottom', labels:{boxWidth:10,font:{size:9.5}}}}}
    });
    new Chart(document.getElementById('chLiveTime'), {
      type:'bar', data:{ labels: timeEntries.map(([k])=>PAGE_TITLE[k]||k), datasets:[{ data: timeEntries.map(([,v])=>Math.round(v)), backgroundColor:'#B9902E', borderRadius:6 }]},
      options:{responsive:true, maintainAspectRatio:false, indexAxis:'y', plugins:{legend:{display:false}}, scales:{x:{beginAtZero:true,grid:{color:'#EEE3D0'}}, y:{grid:{display:false},ticks:{font:{size:9.5}}}}}
    });
  }
}

