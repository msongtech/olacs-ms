/* Staff chat and external communications center. Provider credentials belong in
   Supabase Functions secrets; this browser module only stores non-secret routing
   metadata such as sender IDs, reply-to addresses and the official school number. */
const COMMS_ADMIN_ROLES = new Set(['Developer','Super Administrator','Administrator']);
let commsWidgetState = null;
let commsPageState = { audience:'parents', channel:'whatsapp', selected:{} };

function commsEsc(value){
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[ch]));
}
function commsIsAdmin(){ return !!(App.session && COMMS_ADMIN_ROLES.has(App.session.role)); }
function commsIsStaff(){ return !!(App.session && !['Parent','Student'].includes(App.session.role) && App.session.status !== 'Pending Approval' && App.session.status !== 'Suspended'); }
function commsProviderSettings(){
  if(!SETTINGS.commsChannels) SETTINGS.commsChannels = {};
  const old = SETTINGS.commsChannels;
  old.whatsapp = Object.assign({enabled:false, provider:'', officialNumber:''}, old.whatsapp || {});
  old.sms = Object.assign({enabled:false, provider:'', senderId:'', mappedNumber:''}, old.sms || {});
  old.email = Object.assign({enabled:false, provider:'', fromName:'', replyTo:''}, old.email || {});
  return old;
}
function commsTimestamp(value){
  if(value && typeof value.toMillis === 'function') return value.toMillis();
  if(value && typeof value.seconds === 'number') return value.seconds * 1000;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
function commsTimeLabel(value){
  const stamp = commsTimestamp(value);
  if(!stamp) return '';
  const date = new Date(stamp);
  return date.toLocaleDateString() === new Date().toLocaleDateString()
    ? date.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})
    : date.toLocaleDateString([], {month:'short', day:'numeric'});
}
function commsPhone(raw){ return String(raw || '').replace(/[^\d+]/g, '').replace(/^00/, '+'); }
function commsWhatsAppTargetNumber(recipient){
  const role = String((recipient && recipient.role) || '').trim().toLowerCase();
  const usesOfficialLine = ['administrator','super administrator','secretary','senior secretary','head secretary','accountant','bursar'].includes(role);
  const cfg = commsProviderSettings().whatsapp;
  return usesOfficialLine ? (cfg.officialNumber || '') : ((recipient && recipient.phone) || '');
}
function commsDirectRoomId(a, b){
  const sorted = [String(a), String(b)].sort();
  const encoded = btoa(sorted.join('::')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  return `direct_${encoded}`;
}
function commsStaffLabel(room, uid){
  if(room.type === 'group') return room.title || 'Staff group';
  const other = (room.memberUids || []).find(id=>id !== uid);
  return (room.memberNames && room.memberNames[other]) || 'Staff chat';
}
function commsIsUnread(room, uid){
  const last = room.lastMessage || {};
  return !!(last.senderUid && last.senderUid !== uid && commsTimestamp(last.createdAt) > commsTimestamp((room.readAt || {})[uid]));
}

async function commsLoadStaff(){
  const users = await DB.get('users', {});
  return Object.keys(users || {}).map(id=>Object.assign({uid:id}, users[id] || {}))
    .filter(user=>user.uid !== (App.session && App.session.uid) && user.status === 'Active'
      && !['Parent','Student'].includes(user.role))
    .sort((a,b)=>String(a.name || '').localeCompare(String(b.name || '')));
}

function mountCommsWidget(){
  if(!App.session || !commsIsStaff() || (typeof roleAllows === 'function' && !roleAllows('comms'))){ destroyCommsWidget(); return; }
  if(commsWidgetState && commsWidgetState.uid === App.session.uid){ commsWidgetRender(); return; }
  destroyCommsWidget();
  const root = document.createElement('div');
  root.id = 'commsWidget';
  document.body.appendChild(root);
  commsWidgetState = {uid:App.session.uid, root, open:false, view:'rooms', rooms:[], messages:[], people:[], activeRoomId:'', drafts:{}, status:'', unsubRooms:null, unsubMessages:null, loading:false};
  const state = commsWidgetState;
  root.addEventListener('click', commsWidgetClick);
  root.addEventListener('input',event=>{ if(event.target && event.target.id==='commsWidgetMessage' && commsWidgetState===state) state.drafts[state.activeRoomId]=event.target.value; });
  commsStartIdleTimer(state);
  const db = window.FB && FB.db;
  if(!db){ commsWidgetState.status = 'Supabase chat is unavailable in this session.'; commsWidgetRender(); return; }
  state.unsubRooms = db.collection('comms_rooms')
    .where('memberUids','array-contains',App.session.uid)
    .onSnapshot(snapshot=>{
      if(commsWidgetState !== state || state.uid !== App.session.uid) return;
      state.rooms = snapshot.docs.map(doc=>Object.assign({id:doc.id},doc.data() || {}))
        .sort((a,b)=>commsTimestamp(b.updatedAt)-commsTimestamp(a.updatedAt));
      commsWidgetRender();
    }, err=>{
      if(commsWidgetState === state){ state.status = `Chat connection failed: ${err.message || err}`; commsWidgetRender(); }
    });
  commsWidgetRender();
}

function destroyCommsWidget(){
  if(!commsWidgetState) return;
  if(commsWidgetState.idleTimer) clearTimeout(commsWidgetState.idleTimer);
  if(commsWidgetState.panelCloseTimer) clearTimeout(commsWidgetState.panelCloseTimer);
  if(commsWidgetState.activityHandler){
    ['pointermove','pointerdown','keydown','touchstart','wheel','scroll','input'].forEach(type=>document.removeEventListener(type,commsWidgetState.activityHandler,true));
  }
  try{ if(commsWidgetState.unsubRooms) commsWidgetState.unsubRooms(); }catch(e){}
  try{ if(commsWidgetState.unsubMessages) commsWidgetState.unsubMessages(); }catch(e){}
  if(commsWidgetState.root) commsWidgetState.root.remove();
  commsWidgetState = null;
}

function commsStartIdleTimer(state){
  const hideLauncher = ()=>{
    if(commsWidgetState !== state) return;
    const launcher=state.root.querySelector('.comms-launcher');
    if(launcher && document.activeElement===launcher){ activity({type:'focus-wait'}); return; }
    state.isIdle=true;
    state.restoreTapAt=0;
    if(launcher){
      launcher.classList.add('is-idle');
      launcher.setAttribute('aria-hidden','true');
      launcher.tabIndex=-1;
    }
  };
  const activity = event=>{
    if(commsWidgetState !== state) return;
    const now=Date.now();
    if(state.isIdle){
      const isGesture=event.type==='pointerdown' || (!window.PointerEvent && event.type==='touchstart');
      if(!isGesture) return;
      const point=event.changedTouches && event.changedTouches[0] ? event.changedTouches[0] : event;
      const inBottomRight=point.clientX >= window.innerWidth-96 && point.clientY >= window.innerHeight-96;
      if(!inBottomRight){ state.restoreTapAt=0; return; }
      const interval=event.pointerType==='touch' || event.type==='touchstart' ? 700 : 500;
      if(state.restoreTapAt && now-state.restoreTapAt<=interval){
        state.restoreTapAt=0;
        state.isIdle=false;
        if(state.idleTimer) clearTimeout(state.idleTimer);
        state.idleTimer=setTimeout(hideLauncher,5000);
        commsWidgetRender();
      }else state.restoreTapAt=now;
      return;
    }
    if(event.type==='pointermove' && !state.isIdle && now-(state.lastPointerReset||0)<700) return;
    if(event.type==='pointermove') state.lastPointerReset=now;
    if(state.idleTimer) clearTimeout(state.idleTimer);
    state.idleTimer=setTimeout(hideLauncher,5000);
  };
  state.activityHandler=activity;
  ['pointermove','pointerdown','keydown','touchstart','wheel','scroll','input'].forEach(type=>document.addEventListener(type,activity,true));
  activity({type:'initial'});
}

function commsWidgetRoomMarkup(room){
  const me = App.session.uid, last = room.lastMessage || {};
  const unread = commsIsUnread(room, me);
  const preview = last.text || (room.type === 'group' ? 'Group created' : 'Start a conversation');
  return `<button class="comms-room-row ${unread?'unread':''}" data-comms-action="room" data-room-id="${commsEsc(room.id)}">
    <span class="comms-avatar">${commsEsc(commsStaffLabel(room,me).slice(0,1).toUpperCase())}</span>
    <span class="comms-room-copy"><b>${commsEsc(commsStaffLabel(room,me))}</b><small>${commsEsc((last.senderName ? last.senderName + ': ' : '') + preview)}</small></span>
    <span class="comms-room-meta">${commsEsc(commsTimeLabel(room.updatedAt))}${unread?'<i class="comms-unread-dot"></i>':''}</span>
  </button>`;
}

function commsWidgetRender(){
  const state = commsWidgetState;
  if(!state || !state.root) return;
  const unreadCount = state.rooms.filter(room=>commsIsUnread(room,state.uid)).length;
  let panel = '';
  if(state.open){
    let body = '';
    if(state.view === 'thread'){
      const room = state.rooms.find(item=>item.id === state.activeRoomId) || {id:state.activeRoomId,type:'direct',memberUids:[]};
      const partner = room.type === 'direct' ? (room.memberUids || []).find(id=>id !== state.uid) : '';
      const person = state.people.find(item=>item.uid === partner) || {};
      const cfg = commsProviderSettings();
      body = `<div class="comms-thread-list" id="commsWidgetMessages">${state.messages.length ? state.messages.map(message=>`<div class="comms-message ${message.senderUid===state.uid?'mine':''}"><small>${commsEsc(message.senderName || 'Staff')} · ${commsEsc(commsTimeLabel(message.createdAt))}</small><div>${commsEsc(message.text).replace(/\n/g,'<br>')}</div></div>`).join('') : '<div class="comms-empty">No messages yet. Say hello.</div>'}</div>
        <div class="comms-thread-compose"><textarea id="commsWidgetMessage" maxlength="4000" placeholder="Write a message">${commsEsc(state.drafts[state.activeRoomId] || '')}</textarea><button class="btn sm" data-comms-action="send-message">Send</button></div>
        ${room.type==='direct' ? `<div class="comms-share-row"><button class="btn sm secondary" data-comms-action="staff-share" data-channel="whatsapp" ${(!cfg.whatsapp.enabled || !commsWhatsAppTargetNumber(person))?'disabled':''}>WhatsApp</button><button class="btn sm secondary" data-comms-action="staff-share" data-channel="email" ${(!cfg.email.enabled || !person.email)?'disabled':''}>Email</button></div>` : ''}`;
    }else if(state.view === 'contacts'){
      body = `<div class="comms-modal-actions"><button class="btn sm secondary" data-comms-action="group-view">Create group</button></div>
        <div class="comms-contact-list">${state.people.length ? state.people.map(person=>`<button class="comms-contact-row" data-comms-action="direct" data-user-id="${commsEsc(person.uid)}"><span class="comms-avatar">${commsEsc(String(person.name||'?').slice(0,1).toUpperCase())}</span><span><b>${commsEsc(person.name || 'Staff member')}</b><small>${commsEsc(person.role || 'Staff')}</small></span></button>`).join('') : '<div class="comms-empty">No other active staff accounts are available.</div>'}</div>`;
    }else if(state.view === 'group'){
      body = `<label class="comms-field-label">Group name</label><input class="comms-input" id="commsGroupTitle" maxlength="80" placeholder="For example, Grade 4 staff"><div class="comms-contact-list comms-group-select">${state.people.map(person=>`<label class="comms-contact-row"><input type="checkbox" data-group-member="${commsEsc(person.uid)}"><span class="comms-avatar">${commsEsc(String(person.name||'?').slice(0,1).toUpperCase())}</span><span><b>${commsEsc(person.name || 'Staff member')}</b><small>${commsEsc(person.role || 'Staff')}</small></span></label>`).join('')}</div><button class="btn sm" data-comms-action="create-group">Create group chat</button>`;
    }else{
      body = `<div class="comms-list-actions"><button class="btn sm" data-comms-action="new-chat">New chat</button></div><div class="comms-room-list">${state.rooms.length ? state.rooms.map(commsWidgetRoomMarkup).join('') : '<div class="comms-empty">Your staff conversations will appear here.</div>'}</div>`;
    }
    panel = `<section class="comms-float-panel" aria-label="Staff chat"><header class="comms-float-head">${state.view==='thread'?`<button class="comms-icon-btn" data-comms-action="back" aria-label="Back to conversations">‹</button><b>${commsEsc(commsStaffLabel(state.rooms.find(room=>room.id===state.activeRoomId)||{type:'group',title:'Staff chat'},state.uid))}</b>`:`<b>Staff chat</b><button class="btn sm secondary" data-comms-action="new-chat">New</button>`}<button class="comms-icon-btn" data-comms-action="close" aria-label="Close chat">×</button></header>
        ${state.status?`<div class="comms-widget-status">${commsEsc(state.status)}</div>`:''}<div class="comms-float-body">${body}</div></section>`;
  }
  const launcherMarkup = `<button class="comms-launcher${state.isIdle?' is-idle':''}" data-comms-action="toggle" aria-label="Open staff chat${unreadCount?`, ${unreadCount} unread conversations`:''}" aria-hidden="${state.isIdle?'true':'false'}" tabindex="${state.isIdle?'-1':'0'}" title="Staff chat"><img src="modules/comms/assets/whatsapp-chat-icon.png" alt="">${unreadCount?`<i class="comms-launcher-badge">${unreadCount>99?'99+':unreadCount}</i>`:''}</button>`;
  const closingPanel=state.panelClosing && state.root.querySelector('.comms-float-panel');
  if(closingPanel){
    const launcher=state.root.querySelector('.comms-launcher');
    if(launcher) launcher.outerHTML=launcherMarkup;
    else state.root.insertAdjacentHTML('beforeend',launcherMarkup);
    return;
  }
  state.root.innerHTML = `${panel}${launcherMarkup}`;
  if(state.view === 'thread' && state.open){
    const messages = state.root.querySelector('#commsWidgetMessages');
    if(messages) messages.scrollTop = messages.scrollHeight;
  }
}

function commsCloseWidgetPanel(state){
  if(state.panelCloseTimer) clearTimeout(state.panelCloseTimer);
  state.panelCloseTimer=null;
  state.open=false;
  const panel=state.root.querySelector('.comms-float-panel');
  if(!panel){ state.panelClosing=false; commsWidgetRender(); return; }
  state.panelClosing=true;
  panel.classList.add('is-closing');
  panel.setAttribute('aria-hidden','true');
  panel.inert=true;
  state.panelCloseTimer=setTimeout(()=>{
    if(commsWidgetState!==state || state.open) return;
    panel.remove();
    state.panelClosing=false;
    state.panelCloseTimer=null;
    commsWidgetRender();
  },1500);
}

async function commsOpenThread(roomId){
  const state = commsWidgetState;
  if(!state) return;
  if(!state.people.length) state.people = await commsLoadStaff();
  if(commsWidgetState !== state || !App.session || App.session.uid !== state.uid) return;
  if(state.unsubMessages){ try{state.unsubMessages();}catch(e){} state.unsubMessages = null; }
  state.activeRoomId = roomId; state.view = 'thread'; state.messages = [];
  state.unsubMessages = FB.db.collection('comms_rooms').doc(roomId).collection('messages')
    .orderBy('createdAt','asc').limitToLast(100)
    .onSnapshot(snapshot=>{
      if(commsWidgetState !== state || state.activeRoomId !== roomId) return;
      state.messages = snapshot.docs.map(doc=>Object.assign({id:doc.id},doc.data() || {}));
      commsMarkRoomRead(roomId);
      commsWidgetRender();
    }, err=>{ if(commsWidgetState===state){ state.status = `Message sync failed: ${err.message || err}`; commsWidgetRender(); } });
  commsWidgetRender();
  await commsMarkRoomRead(roomId);
}

async function commsMarkRoomRead(roomId){
  if(!FB.db || !App.session || !roomId) return;
  const room = commsWidgetState && commsWidgetState.rooms.find(item=>item.id===roomId);
  if(!room || !commsIsUnread(room,App.session.uid)) return;
  try{
    const fieldPath = new firebase.firestore.FieldPath('readAt',App.session.uid);
    await FB.db.collection('comms_rooms').doc(roomId).update(fieldPath,Date.now());
  }catch(e){ console.warn('[Comms] Could not update chat read state:',e.message); }
}

async function commsCreateOrOpenDirect(person){
  if(!FB.db || !App.session || !person || !person.uid) throw new Error('Staff chat is not available.');
  const me = App.session.uid, roomId = commsDirectRoomId(me,person.uid), ref = FB.db.collection('comms_rooms').doc(roomId);
  const existing = await ref.get();
  if(!existing.exists){
    const now = Date.now();
    await ref.set({type:'direct',memberUids:[me,person.uid].sort(),memberNames:{[me]:App.session.name,[person.uid]:person.name || person.username || 'Staff'},createdBy:me,createdAt:now,updatedAt:now,readAt:{[me]:now}});
  }
  if(commsWidgetState){ commsWidgetState.open=true; commsWidgetState.people = commsWidgetState.people.length ? commsWidgetState.people : await commsLoadStaff(); }
  await commsOpenThread(roomId);
}

async function commsSendChatMessage(){
  const state = commsWidgetState, input = state && state.root.querySelector('#commsWidgetMessage');
  const text = state && (state.drafts[state.activeRoomId] || (input && input.value) || '').trim();
  if(!text || !state || !state.activeRoomId || !FB.db) return;
  const now = Date.now(), roomRef = FB.db.collection('comms_rooms').doc(state.activeRoomId), messageRef = roomRef.collection('messages').doc();
  const message = {senderUid:App.session.uid,senderName:App.session.name || 'Staff',text,createdAt:now};
  try{
    const batch = FB.db.batch();
    batch.set(messageRef,message);
    batch.update(roomRef,{lastMessage:{text,senderUid:App.session.uid,senderName:App.session.name || 'Staff',createdAt:now},updatedAt:now});
    await batch.commit();
    state.drafts[state.activeRoomId]='';
    if(input) input.value='';
  }catch(err){ state.status = `Message was not sent: ${err.message || err}`; commsWidgetRender(); }
}

function commsOpenDeviceDraft(channel, recipient, message, subject){
  const cfg = commsProviderSettings()[channel] || {};
  if(!cfg.enabled){ alert(`Enable ${channel} in Comms settings before using it.`); return false; }
  let href = '';
  if(channel === 'whatsapp'){
    const phone = commsPhone(commsWhatsAppTargetNumber(recipient)).replace(/\D/g,'');
    if(!phone) return false;
    href = `https://api.whatsapp.com/send/?phone=${phone}&text=${encodeURIComponent(message || '')}`;
  }else if(channel === 'email'){
    if(!recipient.email) return false;
    href = `mailto:${encodeURIComponent(recipient.email)}?subject=${encodeURIComponent(subject || '')}&body=${encodeURIComponent(message || '')}`;
  }else if(channel === 'sms'){
    const phone = commsPhone(recipient.phone);
    if(!phone) return false;
    href = `sms:${phone}?body=${encodeURIComponent(message || '')}`;
  }
  if(href) window.open(href,'_blank','noopener');
  return !!href;
}

async function commsWidgetClick(event){
  const button = event.target.closest('[data-comms-action]');
  if(!button || !commsWidgetState) return;
  const state = commsWidgetState, action = button.dataset.commsAction;
  try{
    if(action==='toggle'){
      if(state.open) commsCloseWidgetPanel(state);
      else{
        if(state.panelCloseTimer) clearTimeout(state.panelCloseTimer);
        state.panelCloseTimer=null;
        state.panelClosing=false;
        state.open=true;
        commsWidgetRender();
      }
    }
    else if(action==='close') commsCloseWidgetPanel(state);
    else if(action==='back'){ if(state.unsubMessages){state.unsubMessages();state.unsubMessages=null;} state.view='rooms'; state.activeRoomId=''; commsWidgetRender(); }
    else if(action==='new-chat'){
      state.loading=true; state.people=await commsLoadStaff(); state.view='contacts'; state.loading=false; commsWidgetRender();
    }else if(action==='group-view'){
      state.view='group'; commsWidgetRender();
    }else if(action==='room') await commsOpenThread(button.dataset.roomId);
    else if(action==='direct'){
      const person = state.people.find(item=>item.uid===button.dataset.userId);
      if(person) await commsCreateOrOpenDirect(person);
    }else if(action==='create-group'){
      const selected = Array.from(state.root.querySelectorAll('[data-group-member]:checked')).map(el=>el.dataset.groupMember);
      if(!selected.length){ alert('Choose at least one staff member for the group.'); return; }
      if(selected.length > 49){ alert('A staff group can include up to 49 other people.'); return; }
      const title = (state.root.querySelector('#commsGroupTitle') || {}).value.trim() || 'Staff group';
      const now = Date.now(), people = state.people.filter(person=>selected.includes(person.uid));
      const names = Object.fromEntries([[App.session.uid,App.session.name],...people.map(person=>[person.uid,person.name || person.username || 'Staff'])]);
      const ref = FB.db.collection('comms_rooms').doc();
      await ref.set({type:'group',title,memberUids:[App.session.uid,...selected].filter((id,i,all)=>all.indexOf(id)===i),memberNames:names,createdBy:App.session.uid,createdAt:now,updatedAt:now,readAt:{[App.session.uid]:now}});
      await commsOpenThread(ref.id);
    }else if(action==='send-message') await commsSendChatMessage();
    else if(action==='staff-share'){
      const room = state.rooms.find(item=>item.id===state.activeRoomId);
      const other = room && room.memberUids.find(id=>id!==state.uid);
      const person = state.people.find(item=>item.uid===other);
      const message = (state.root.querySelector('#commsWidgetMessage') || {}).value.trim();
      if(!person){ alert('Could not load that staff member.'); return; }
      if(!message){ alert('Write a message first.'); return; }
      if(!commsOpenDeviceDraft(button.dataset.channel,person,message,'')) alert(`That staff member has no ${button.dataset.channel==='email'?'email address':'phone number'} on their user profile.`);
    }
  }catch(err){
    state.loading=false;
    state.status = err && err.message ? err.message : 'The action could not be completed.';
    commsWidgetRender();
  }
}

function commsRecipientPhone(record){ return record.phone || record.mobile || record.mobileNumber || record.telephone || ''; }
function commsRecipients(audience){
  return (async()=>{
    if(audience==='users'){
      const users = await DB.get('users',{});
      return Object.keys(users || {}).map(id=>{
        const user = users[id] || {};
        return {id, name:user.name || user.username || 'System user', role:user.role || '', phone:commsRecipientPhone(user), email:user.email || '', active:user.status==='Active'};
      }).filter(user=>user.active).sort((a,b)=>a.name.localeCompare(b.name));
    }
    const parents = await DB.get('parentsRegistry',{});
    return Object.keys(parents || {}).map(id=>{
      const parent = parents[id] || {};
      return {id, name:parent.name || 'Parent / guardian', role:parent.relationship || 'Parent', phone:parent.phone || '', email:parent.email || '', active:true, pupils:(parent.linkedPupils || []).map(p=>p.pupilName).filter(Boolean)};
    }).filter(parent=>parent.phone || parent.email).sort((a,b)=>a.name.localeCompare(b.name));
  })();
}

function commsContactHasChannel(recipient,channel){
  if(channel==='email') return !!recipient.email;
  if(channel==='whatsapp') return !!commsWhatsAppTargetNumber(recipient);
  return !!recipient.phone;
}
function commsDeliveryReady(){ return !!(window.APP_FEATURE_FLAGS && window.APP_FEATURE_FLAGS.commsCloudFunctions===true && window.FB && FB.functions); }
async function commsSaveDeliveryRecord(channel,status,count){
  const records = await DB.get('commsDeliveryLog',[]), list = Array.isArray(records) ? records : [];
  list.unshift({channel,status,count,createdAt:Date.now(),createdBy:App.session.name || '',actorUid:App.session.uid || ''});
  await DB.set('commsDeliveryLog',list.slice(0,50));
}

async function renderComms(){
  const main = document.getElementById('mainArea');
  if(!main) return;
  const admin = commsIsAdmin();
  const cfg = commsProviderSettings();
  const audience = commsPageState.audience || 'parents', channel = commsPageState.channel || 'whatsapp';
  const recipients = admin ? await commsRecipients(audience) : [];
  const deliveryLog = admin ? await DB.get('commsDeliveryLog',[]) : [];
  const selectedCount = Object.keys(commsPageState.selected || {}).filter(key=>commsPageState.selected[key]).length;
  main.innerHTML = `<div class="page-head comms-page-head"><div><h1>Comms</h1><div class="meta">Staff conversations and school communications</div></div><button class="btn" id="openStaffChat">Open staff chat</button></div>
    <div class="comms-overview-grid"><div class="comms-overview-card"><span class="comms-card-icon">&#128172;</span><div><b>Staff chat</b><small>Real-time direct and group messages inside the school system.</small></div><button class="btn sm secondary" id="openStaffChat2">Open chat</button></div>
      <div class="comms-overview-card"><span class="comms-card-icon">&#128225;</span><div><b>External delivery</b><small>${commsDeliveryReady()?'Server-side delivery is available for configured channels.':'Provider delivery needs a Supabase sendSchoolCommunication function and server-side credentials.'}</small></div></div></div>
    ${admin ? `<section class="panel comms-external-panel"><div class="comms-section-head"><div><h2>External communication</h2><div class="panel-sub">Send to system users or parent and guardian records by WhatsApp, SMS or email.</div></div></div>
      <div class="comms-composer-grid"><div class="field"><label>Recipients</label><select id="commsAudience"><option value="parents" ${audience==='parents'?'selected':''}>Parents and guardians</option><option value="users" ${audience==='users'?'selected':''}>Active system users</option></select></div>
      <div class="field"><label>Channel</label><select id="commsChannel"><option value="whatsapp" ${channel==='whatsapp'?'selected':''}>WhatsApp</option><option value="sms" ${channel==='sms'?'selected':''}>SMS</option><option value="email" ${channel==='email'?'selected':''}>Email</option></select></div>
      ${channel==='email'?'<div class="field comms-subject"><label>Subject</label><input id="commsSubject" maxlength="160" placeholder="Message subject"></div>':''}
      <div class="field comms-message-field"><label>Message</label><textarea id="commsExternalMessage" rows="4" maxlength="4000" placeholder="Write the message to send"></textarea></div></div>
      <div class="comms-recipient-tools"><b>Choose recipients <span class="comms-count">${recipients.length}</span></b><button class="btn sm secondary" id="commsSelectAll">${selectedCount ? 'Clear selection' : 'Select all available'}</button></div>
      <div class="comms-recipient-list">${recipients.length ? recipients.map(person=>{
        const has = commsContactHasChannel(person,channel), checked = !!commsPageState.selected[person.id];
        const channelPhone = channel==='whatsapp' ? commsWhatsAppTargetNumber(person) : person.phone;
        const phoneLabel = channel==='whatsapp' ? 'WhatsApp' : 'Phone';
        const details = [person.role, channelPhone ? `${phoneLabel} ${channelPhone}`:`No ${phoneLabel.toLowerCase()}`, person.email ? person.email:'No email'].filter(Boolean).join(' · ');
        return `<label class="comms-recipient ${has?'':'unavailable'}"><input type="checkbox" data-comms-recipient="${commsEsc(person.id)}" ${checked?'checked':''} ${has?'':'disabled'}><span><b>${commsEsc(person.name)}</b><small>${commsEsc(details)}${person.pupils&&person.pupils.length?` · Pupils: ${commsEsc(person.pupils.join(', '))}`:''}</small></span><i>${has?'Available':'Missing contact'}</i></label>`;
      }).join(''):'<div class="comms-empty">No recipients with saved contact details were found. Add parent phone/email details in Parent Records or complete user profiles.</div>'}</div>
      <div class="comms-provider-hint">${cfg[channel].enabled?`<b>${commsEsc(cfg[channel].provider || channel)} enabled.</b>`:`<b>${channel[0].toUpperCase()+channel.slice(1)} is disabled in platform settings.</b>`} ${channel==='sms'?'Official sender branding requires the configured SMS provider mapping and server delivery function.':''} ${channel==='whatsapp'?'WhatsApp API messages require the server delivery function; one-recipient drafts can be opened in WhatsApp.':''} ${channel==='email'?'Bulk email requires the server email service; one-recipient drafts can be opened in the device email app.':''}</div>
      <div class="comms-send-row"><span id="commsSendStatus" role="status"></span><button class="btn" id="commsSendBtn">${commsDeliveryReady()?'Send via configured provider':'Send / open message'}</button></div>
    </section>
    <details class="panel comms-settings"><summary><b>Communication platform settings</b><small>Configure sender details and provider names. API credentials are never stored in this browser.</small></summary>
      <div class="comms-provider-grid">
        <div class="comms-provider-card"><h3>WhatsApp</h3><label class="comms-check"><input type="checkbox" id="commsWhatsappEnabled" ${cfg.whatsapp.enabled?'checked':''}> Enable WhatsApp</label><label>API/provider name<input id="commsWhatsappProvider" value="${commsEsc(cfg.whatsapp.provider)}" placeholder="Existing WhatsApp provider"></label><label>Official school WhatsApp number<input id="commsWhatsappNumber" value="${commsEsc(cfg.whatsapp.officialNumber)}" placeholder="+260…"></label></div>
        <div class="comms-provider-card"><h3>SMS</h3><label class="comms-check"><input type="checkbox" id="commsSmsEnabled" ${cfg.sms.enabled?'checked':''}> Enable SMS</label><label>SMS provider<input id="commsSmsProvider" value="${commsEsc(cfg.sms.provider)}" placeholder="SMS gateway"></label><label>Provider sender ID<input id="commsSmsSender" value="${commsEsc(cfg.sms.senderId)}" placeholder="Approved sender ID"></label><label>Mapped official school number<input id="commsSmsNumber" value="${commsEsc(cfg.sms.mappedNumber)}" placeholder="E.164 number assigned to the school"></label></div>
        <div class="comms-provider-card"><h3>Email</h3><label class="comms-check"><input type="checkbox" id="commsEmailEnabled" ${cfg.email.enabled?'checked':''}> Enable email</label><label>Email service/provider<input id="commsEmailProvider" value="${commsEsc(cfg.email.provider)}" placeholder="Email service"></label><label>From name<input id="commsEmailFrom" value="${commsEsc(cfg.email.fromName)}" placeholder="School name"></label><label>Reply-to address<input id="commsEmailReply" type="email" value="${commsEsc(cfg.email.replyTo)}" placeholder="office@example.org"></label></div>
      </div><div class="comms-secret-note">Provider API keys and the actual WhatsApp/SMS/email transport must be configured in Supabase Functions secrets. The server function must verify the caller’s admin role, validate contacts, send through the selected provider, and return per-recipient delivery results.</div><button class="btn sm" id="saveCommsSettings">Save platform settings</button>
    </details>
    <section class="panel comms-log-panel"><h2>Recent delivery requests</h2><div class="panel-sub">Draft openings are recorded as drafts; only a successful provider response is recorded as sent.</div><div class="table-wrap"><table><thead><tr><th>Time</th><th>Channel</th><th>Status</th><th>Recipients</th><th>Requested by</th></tr></thead><tbody>${(Array.isArray(deliveryLog)?deliveryLog:[]).slice(0,15).map(item=>`<tr><td>${commsEsc(fmtDateTime(item.createdAt))}</td><td>${commsEsc(item.channel)}</td><td>${commsEsc(String(item.status||'').replace(/_/g,' '))}</td><td>${commsEsc(item.count)}</td><td>${commsEsc(item.createdBy)}</td></tr>`).join('') || '<tr><td colspan="5" class="comms-table-empty">No external messages have been requested.</td></tr>'}</tbody></table></div></section>` : `<section class="panel comms-staff-note"><h2>Staff communication</h2><p>Use the floating chat button to start a real-time direct or group conversation. WhatsApp and email sharing are enabled by the platform settings and the contact details in each staff profile.</p><p>External school-wide messaging is available to Developer, Super Administrator and Administrator accounts.</p></section>`}`;

  const openChat = ()=>{ if(!commsWidgetState) mountCommsWidget(); if(commsWidgetState){commsWidgetState.open=true;commsWidgetState.view='rooms';commsWidgetRender();} };
  const chatButton = document.getElementById('openStaffChat'); if(chatButton) chatButton.onclick=openChat;
  const chatButton2 = document.getElementById('openStaffChat2'); if(chatButton2) chatButton2.onclick=openChat;
  if(!admin) return;
  optionalChangeTarget('commsAudience').onchange = event=>{ commsPageState.audience=event.target.value; commsPageState.selected={}; renderComms(); };
  optionalChangeTarget('commsChannel').onchange = event=>{ commsPageState.channel=event.target.value; commsPageState.selected={}; renderComms(); };
  document.querySelectorAll('[data-comms-recipient]').forEach(input=>input.onchange=()=>{ commsPageState.selected[input.dataset.commsRecipient]=input.checked; });
  document.getElementById('commsSelectAll').onclick=()=>{
    const candidates=recipients.filter(person=>commsContactHasChannel(person,channel));
    const shouldSelect=!candidates.length || !candidates.every(person=>commsPageState.selected[person.id]);
    commsPageState.selected={}; if(shouldSelect) candidates.forEach(person=>commsPageState.selected[person.id]=true);
    renderComms();
  };
  document.getElementById('saveCommsSettings').onclick=async()=>{
    if(!commsIsAdmin()) return;
    SETTINGS.commsChannels={
      whatsapp:{enabled:document.getElementById('commsWhatsappEnabled').checked,provider:document.getElementById('commsWhatsappProvider').value.trim(),officialNumber:document.getElementById('commsWhatsappNumber').value.trim()},
      sms:{enabled:document.getElementById('commsSmsEnabled').checked,provider:document.getElementById('commsSmsProvider').value.trim(),senderId:document.getElementById('commsSmsSender').value.trim(),mappedNumber:document.getElementById('commsSmsNumber').value.trim()},
      email:{enabled:document.getElementById('commsEmailEnabled').checked,provider:document.getElementById('commsEmailProvider').value.trim(),fromName:document.getElementById('commsEmailFrom').value.trim(),replyTo:document.getElementById('commsEmailReply').value.trim()}
    };
    await DB.set('settings',SETTINGS); await logAction('Updated communications platform settings');
    await renderComms();
    const status=document.getElementById('commsSendStatus'); if(status) status.textContent='Platform settings saved.';
  };
  document.getElementById('commsSendBtn').onclick=async()=>{
    const status=document.getElementById('commsSendStatus'), message=document.getElementById('commsExternalMessage').value.trim(), subject=(document.getElementById('commsSubject')||{}).value || '';
    const selected=recipients.filter(person=>commsPageState.selected[person.id]);
    if(!selected.length){status.textContent='Select at least one recipient.';return;}
    if(selected.length>250){status.textContent='Select 250 or fewer recipients per send.';return;}
    if(!message){status.textContent='Enter a message first.';return;}
    if(!cfg[channel].enabled){status.textContent=`Enable ${channel} in Communication platform settings first.`;return;}
    if(selected.some(person=>!commsContactHasChannel(person,channel))){status.textContent=`Some selected recipients have no ${channel==='email'?'email address':'phone number'}.`;return;}
    status.textContent='Preparing…';
    if(commsDeliveryReady()){
      try{
        const callable=FB.functions.httpsCallable('sendSchoolCommunication');
        const result=await callable({channel,audience,subject,message,schoolName:SETTINGS.schoolName || '',sender:cfg[channel],recipients:selected.map(person=>({id:person.id,name:person.name,phone:person.phone||'',email:person.email||''}))});
        const data=(result && result.data) || {};
        if(data.success === false || (!Object.prototype.hasOwnProperty.call(data,'sentCount') && !Object.prototype.hasOwnProperty.call(data,'acceptedCount') && data.status !== 'sent')) throw new Error(data.message || 'The provider function did not confirm delivery.');
        const sent=Number(data.sentCount || data.acceptedCount || 0);
        const failed=Number(data.failedCount || 0);
        const outcome=failed || sent < selected.length ? 'partial' : 'sent';
        await commsSaveDeliveryRecord(channel,outcome,sent || selected.length);
        await logAction(`Requested ${channel} communication to ${selected.length} recipient(s); provider accepted ${sent}`);
        const messageText=data.message || `${sent || selected.length} message(s) accepted by the provider${failed?`; ${failed} failed`:''}.`;
        await renderComms();
        const refreshedStatus=document.getElementById('commsSendStatus'); if(refreshedStatus) refreshedStatus.textContent=messageText;
      }catch(err){
        status.textContent=`Provider delivery failed; no success was recorded. ${err.message || err}`;
      }
      return;
    }
    if(selected.length !== 1){status.textContent='No server delivery function is connected. Bulk delivery was not sent; connect the protected Supabase sendSchoolCommunication function.';return;}
    if(!commsOpenDeviceDraft(channel,selected[0],message,subject)){status.textContent=`Could not open a ${channel} draft. Check the recipient contact details and platform setting.`;return;}
    await commsSaveDeliveryRecord(channel,'draft_opened',1);
    await renderComms();
    const refreshedStatus=document.getElementById('commsSendStatus'); if(refreshedStatus) refreshedStatus.textContent=`A ${channel} draft was opened in your device app. It has not been sent from the school system.`;
  };
}
