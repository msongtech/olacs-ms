/* Attendance notice configuration and audit trail.
   This project has no SMS/email transport configured. The service records internal
   decisions only and deliberately never sends data to an external provider. */
function parentNotificationConfig(){
  SETTINGS.parentNotifications = Object.assign({
    enabled:false,
    mode:'internal-only',
    triggers:{absent:true,late:false,present:false},
    template:'Hello, {pupilName} was marked {status} on {date}. - {schoolName}',
    provider:{name:'',senderId:'',configured:false}
  }, SETTINGS.parentNotifications || {});
  SETTINGS.parentNotifications.triggers = Object.assign({absent:true,late:false,present:false}, SETTINGS.parentNotifications.triggers || {});
  SETTINGS.parentNotifications.provider = Object.assign({name:'',senderId:'',configured:false}, SETTINGS.parentNotifications.provider || {});
  return SETTINGS.parentNotifications;
}

function parentPhoneValid(raw){
  const digits = String(raw||'').replace(/\D/g,'');
  return digits.length >= 8 && digits.length <= 15;
}

function parentPhoneMasked(raw){
  const digits = String(raw||'').replace(/\D/g,'');
  return digits.length >= 4 ? `•••• ${digits.slice(-4)}` : 'Not recorded';
}

function parentNoticeText(config, pupil, status, date){
  const values = {
    pupilName:pupil.name || 'Pupil',
    status:String(status||'').replace(/^./, c=>c.toUpperCase()),
    date:typeof fmtDate === 'function' ? fmtDate(date) : date,
    schoolName:(SETTINGS && SETTINGS.schoolName) || 'School'
  };
  return String(config.template || '')
    .replace(/\{(pupilName|status|date|schoolName)\}/g, (_, key)=>values[key]);
}

async function recordAttendanceNotificationEvents({termId,classKey,date,students,record,indices}){
  if(!App.session || (!roleAllows('attendance') && !roleAllows('pupilattendance'))) return {created:0, skipped:'permission'};
  const config = parentNotificationConfig();
  if(!config.enabled) return {created:0, skipped:'disabled'};
  const storedHistory = await DB.get('parentNotificationHistory', []);
  const history = Array.isArray(storedHistory) ? storedHistory : [];
  const existing = new Set(history.map(item=>item.key));
  let created = 0;
  const targetIndices = Array.isArray(indices) ? indices : (students || []).map((_,i)=>i);
  targetIndices.forEach(idx=>{
    const pupil=(students||[])[idx];
    if(!pupil) return;
    const status = record && record[idx];
    if(!status || !config.triggers[status]) return;
    const pupilId = pupil.admNo || pupil.id || idx;
    const key = [termId,classKey,date,pupilId,status].join('::');
    if(existing.has(key)) return;
    const contactValid = parentPhoneValid(pupil.guardianPhone);
    const disposition = !contactValid
      ? 'invalid_parent_contact'
      : config.mode === 'automatic'
        ? 'blocked_provider_unconfigured'
        : 'internal_only_not_sent';
    history.unshift({
      key,
      createdAt:new Date().toISOString(),
      createdBy:App.session.name || '',
      actorUid:App.session.uid || '',
      termId,classKey,date,
      pupilName:pupil.name || '',
      pupilId:String(pupilId),
      attendanceStatus:status,
      contact:parentPhoneMasked(pupil.guardianPhone),
      disposition,
      messagePreview:parentNoticeText(config,pupil,status,date)
    });
    existing.add(key);
    created++;
  });
  if(created){
    await DB.set('parentNotificationHistory', history.slice(0,200));
    await logAction(`Recorded ${created} attendance parent-notification event(s); no external message was sent`);
  }
  return {created};
}
