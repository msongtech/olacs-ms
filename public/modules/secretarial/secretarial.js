const SECRETARIAL_MODULES = [
  {key:'dashboard', group:'Overview', title:'Secretarial Dashboard', description:'Morning view of the office workload, people and follow-ups.', priority:'Critical', internal:true},
  {key:'schoolProfile', group:'Overview', title:'School & Secretary Profile', description:'School type, population, office roles, equipment and connectivity profile.', priority:'High', workspace:true},
  {key:'studentRecords', group:'Records & Enrollment', title:'Student & Pupil Records', description:'Admissions, personal details, guardians, status, transfers and printable lists.', priority:'Critical', page:'enrollment'},
  {key:'admissions', group:'Records & Enrollment', title:'Admissions & Enrollment', description:'Applications, interviews, required documents, decisions, admission numbers and enrollment confirmation.', priority:'Critical', workspace:true},
  {key:'parents', group:'Records & Enrollment', title:'Parent & Guardian Management', description:'Parent profiles, linked children, contacts and communication history.', priority:'High', page:'parents'},
  {key:'staff', group:'People & Communication', title:'Staff & Personnel Records', description:'Teacher and non-teaching staff directory, contacts, qualifications and employment records.', priority:'High', workspace:true},
  {key:'correspondence', group:'People & Communication', title:'Incoming & Outgoing Correspondence', description:'Letters, emails and official correspondence with references, deadlines and status.', priority:'Critical', workspace:true},
  {key:'communication', group:'People & Communication', title:'Communication Management', description:'Messages, notices, contact groups, channels and delivery follow-up.', priority:'High', workspace:true},
  {key:'calls', group:'People & Communication', title:'Telephone & Call Management', description:'Caller details, requested person, actions and follow-up tracking.', priority:'High', workspace:true},
  {key:'contacts', group:'People & Communication', title:'School Contacts Directory', description:'Internal and external contacts with quick search.', priority:'High', workspace:true},
  {key:'documents', group:'Documents & Letters', title:'Document Management', description:'Documents, policies, forms, certificates, reports and expiry tracking.', priority:'High', workspace:true},
  {key:'letters', group:'Documents & Letters', title:'Letter & Certificate Generation', description:'Track admission, transfer, recommendation, attendance and other generated letters.', priority:'High', workspace:true},
  {key:'visitors', group:'Reception & Calendar', title:'Visitor Management', description:'Visitor registration, purpose, time in/out, verification and history.', priority:'High', workspace:true},
  {key:'appointments', group:'Reception & Calendar', title:'Appointment & Reception', description:'Parent, staff, management and external appointments with reminders.', priority:'High', workspace:true},
  {key:'meetings', group:'Reception & Calendar', title:'Meeting Management', description:'Agendas, attendance, minutes, decisions and action ownership.', priority:'Medium', workspace:true},
  {key:'calendar', group:'Reception & Calendar', title:'School Calendar & Events', description:'Academic dates, ceremonies, trips, closures and reminders.', priority:'Medium', workspace:true},
  {key:'requests', group:'Requests & Workflow', title:'General School Requests', description:'Transfers, letters, certificates, replacement documents, inquiries and fee questions.', priority:'Critical', workspace:true},
  {key:'complaints', group:'Requests & Workflow', title:'Complaint & Inquiry Management', description:'Responsible person, actions, follow-up dates, resolution and status history.', priority:'High', workspace:true},
  {key:'tasks', group:'Requests & Workflow', title:'Task & Follow-up Management', description:'Tasks created from requests with assignee, due date, priority and status.', priority:'High', workspace:true},
  {key:'workflow', group:'Requests & Workflow', title:'Workflow & Approval', description:'Review and approval queue for letters, admissions, transfers and official requests.', priority:'High', workspace:true},
  {key:'examinations', group:'Academic Administration', title:'Examination Administration', description:'Candidate lists, examination numbers, schedules, records and transcripts.', priority:'High', page:'examinations'},
  {key:'attendance', group:'Academic Administration', title:'Attendance & Absence Administration', description:'Absences, parent explanations, sign-out records and absence reporting.', priority:'High', page:'attendance'},
  {key:'reports', group:'Academic Administration', title:'Printing & Reporting Centre', description:'Student, staff, enrollment, correspondence, visitor and request reports.', priority:'High', page:'reports'},
  {key:'inventory', group:'Office Administration', title:'School Inventory & Supplies', description:'Stationery, stock levels, issuing, reorder requests and suppliers.', priority:'Medium', page:'inventory'},
  {key:'assets', group:'Office Administration', title:'School Assets & Equipment', description:'Computers, printers, furniture, vehicles and responsible users.', priority:'Medium', page:'assetmanagement'},
  {key:'compliance', group:'Office Administration', title:'Registration & Compliance', description:'Licenses, inspections, government records and renewal dates.', priority:'High', workspace:true},
  {key:'archive', group:'Office Administration', title:'Archive & Records Retention', description:'Historical records, retention periods, archived documents and restore workflow.', priority:'Medium', workspace:true},
  {key:'officeReports', group:'Office Administration', title:'Office Reports', description:'Live registers and workload summaries for daily administration.', priority:'High', internal:true},
  {key:'importHistory', group:'Security & Audit', title:'Bulk Import History', description:'Review workbook imports, outcomes, rejected rows and rollback events.', priority:'High', internal:true},
  {key:'security', group:'Security & Audit', title:'Security & User Permissions', description:'Secretary, senior secretary, head secretary, headteacher and administrator access.', priority:'Critical', page:'settings'},
  {key:'audit', group:'Security & Audit', title:'Activity & Audit Log', description:'Who edited records, generated documents and approved requests.', priority:'High', audit:true}
];

const SECRETARIAL_QUICK_ACTIONS = [
  {key:'studentRecords', ic:'&#128100;', label:'Add student', action:'newStudent'},
  {key:'parents', ic:'&#128101;', label:'Add parent', action:'newParent'},
  {key:'staff', ic:'&#128188;', label:'Add staff', action:'newStaff'},
  {key:'admissions', ic:'&#128203;', label:'New admission', action:'newAdmission'},
  {key:'visitors', ic:'&#128694;', label:'Register visitor', action:'newVisitor'},
  {key:'appointments', ic:'&#128197;', label:'New appointment', action:'newAppointment'},
  {key:'calls', ic:'&#9742;', label:'Log call', action:'newCall'},
  {key:'correspondence', ic:'&#9993;', label:'Record correspondence', action:'newCorrespondence'},
  {key:'letters', ic:'&#128196;', label:'Create letter', action:'newLetter'},
  {key:'letters', ic:'&#127891;', label:'Create certificate', action:'newCertificate'},
  {key:'meetings', ic:'&#128221;', label:'Schedule meeting', action:'newMeeting'},
  {key:'requests', ic:'&#128203;', label:'Create request', action:'newRequest'},
  {key:'tasks', ic:'&#9745;', label:'Create task', action:'newTask'},
  {key:'documents', ic:'&#128196;', label:'Add document', action:'newDocument'}
];

const SECRETARIAL_REPORT_NAV_ACTIONS = [
  {key:'officeReports', ic:'&#128202;', label:'Reports center'},
  {key:'reportBuilder', ic:'&#9881;', label:'Custom report'},
  {key:'importHistory', ic:'&#128196;', label:'Import history'}
];

function secretarialReportNavMarkup(){
  const permittedActions = SECRETARIAL_REPORT_NAV_ACTIONS.filter(action=>secModuleAllowed(action.key==='reportBuilder' ? 'officeReports' : action.key));
  if(!permittedActions.length) return '';
  const active = App.page==='secretarial' && ['officeReports','importHistory'].includes(App.secretarialSection);
  const expanded = App.secretarialReportsNavExpanded !== false || active;
  return '<li class="nav-item secretarial-reports-parent '+(active?'active':'')+'" data-togglesecretarialreportsnav="1" style="font-size:12px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;"><span><span class="ic">&#128202;</span><span>Reports</span></span><span class="collapse-arrow">'+(expanded?'&#9662;':'&#9656;')+'</span></li>'+(expanded?'<ul class="nav-list secretarial-report-subnav" style="padding-left:20px;">'+permittedActions.map(action=>{const itemActive=App.page==='secretarial' && ((action.key==='officeReports' || action.key==='reportBuilder') && App.secretarialSection==='officeReports' || action.key==='importHistory' && App.secretarialSection==='importHistory'); return '<li class="nav-item '+(itemActive?'active':'')+'" data-secretarial-report-nav="'+action.key+'" style="font-size:12px;"><span class="ic">'+action.ic+'</span><span>'+action.label+'</span></li>';}).join('')+'</ul>':'');
}

const SECRETARIAL_WORKSPACES = {
  schoolProfile: {storageKey:'secretarial:school-profile', singular:'School profile', fields:[
    {key:'schoolName', label:'School name', required:true},
    {key:'schoolType', label:'School type', type:'select', options:['Primary','Secondary','Combined','Other'], required:true},
    {key:'dayBoarding', label:'Attendance model', type:'select', options:['Day','Boarding','Day and Boarding']},
    {key:'physicalAddress', label:'Physical address', type:'textarea'},
    {key:'postalAddress', label:'Postal address'},
    {key:'phone', label:'Telephone'},
    {key:'email', label:'School email', type:'email'},
    {key:'website', label:'Website'},
    {key:'registrationNo', label:'Registration number'},
    {key:'headteacher', label:'Headteacher'},
    {key:'secretary', label:'Secretary'},
    {key:'studentCount', label:'Student count', type:'number'},
    {key:'staffCount', label:'Staff count', type:'number'},
    {key:'departments', label:'Departments', type:'textarea'},
    {key:'officeInfo', label:'Office information', type:'textarea'},
    {key:'equipment', label:'Office equipment', type:'textarea'},
    {key:'internetAccess', label:'Internet access'}
  ]},
  admissions: {storageKey:'secretarial:admissions', singular:'Admission application', fields:[
    {key:'applicant', label:'Applicant name', required:true},
    {key:'guardian', label:'Parent / guardian', required:true},
    {key:'phone', label:'Phone number'},
    {key:'email', label:'Email', type:'email'},
    {key:'applicationDate', label:'Application date', type:'date', required:true},
    {key:'classApplied', label:'Class applied for'},
    {key:'previousSchool', label:'Previous school'},
    {key:'interviewDate', label:'Interview date', type:'date'},
    {key:'interviewNotes', label:'Interview notes', type:'textarea'},
    {key:'requiredDocuments', label:'Required documents', type:'textarea'},
    {key:'admissionNo', label:'Admission number'},
    {key:'decision', label:'Decision', type:'select', options:['Pending','Approved','Rejected','Waitlisted']},
    {key:'status', label:'Status', type:'select', options:['Draft','Submitted','Under Review','Interview','Waitlisted','Approved','Rejected','Enrolled']},
    {key:'notes', label:'Notes', type:'textarea'}
  ]},
  staff: {storageKey:'secretarial:staff', singular:'Staff record', fields:[
    {key:'fullName', label:'Full name', required:true},
    {key:'staffType', label:'Staff type', type:'select', options:['Teacher','Non-teaching staff','Management','Support staff'], required:true},
    {key:'staffId', label:'Staff ID'},
    {key:'department', label:'Department'},
    {key:'position', label:'Position'},
    {key:'phone', label:'Phone'},
    {key:'email', label:'Email', type:'email'},
    {key:'startDate', label:'Start date', type:'date'},
    {key:'qualifications', label:'Qualifications', type:'textarea'},
    {key:'emergencyContact', label:'Emergency contact'},
    {key:'employmentStatus', label:'Employment status', type:'select', options:['Active','On Leave','Transferred','Suspended','Resigned','Retired','Terminated','Archived']},
    {key:'notes', label:'Notes', type:'textarea'}
  ]},
  correspondence: {storageKey:'secretarial:correspondence', singular:'Correspondence', fields:[
    {key:'direction', label:'Direction', type:'select', options:['Incoming','Outgoing'], required:true},
    {key:'reference', label:'Reference number', required:true},
    {key:'date', label:'Date', type:'date', required:true},
    {key:'sender', label:'Sender'},
    {key:'senderOrg', label:'Sender organization'},
    {key:'recipient', label:'Recipient'},
    {key:'subject', label:'Subject', required:true},
    {key:'category', label:'Category', type:'select', options:['Government / DEBS','Examination council','Parent','Supplier','Staff','Official','Other']},
    {key:'priority', label:'Priority', type:'select', options:['Low','Medium','High','Urgent']},
    {key:'deadline', label:'Deadline', type:'date'},
    {key:'assignedTo', label:'Assigned person'},
    {key:'actionRequired', label:'Action required', type:'textarea'},
    {key:'status', label:'Status', type:'select', options:['New','In Progress','Awaiting Response','Completed','Closed']},
    {key:'attachmentName', label:'Attachment name'},
    {key:'notes', label:'Notes', type:'textarea'}
  ]},
  communication: {storageKey:'secretarial:communication', singular:'Communication item', fields:[
    {key:'channel', label:'Channel', type:'select', options:['SMS','WhatsApp','Email','Phone','Printed Letter','School Notice']},
    {key:'audience', label:'Audience / Group', required:true},
    {key:'recipient', label:'Recipient or contact group'},
    {key:'subject', label:'Subject'},
    {key:'body', label:'Message', type:'textarea'},
    {key:'scheduledDate', label:'Scheduled date', type:'date'},
    {key:'template', label:'Message template'},
    {key:'status', label:'Status', type:'select', options:['Draft','Scheduled','Sent','Partially Delivered','Completed']},
    {key:'deliveryStatus', label:'Delivery status'},
    {key:'notes', label:'Message notes', type:'textarea'}
  ]},
  calls: {storageKey:'secretarial:calls', singular:'Call record', fields:[
    {key:'caller', label:'Caller', required:true},
    {key:'phone', label:'Phone number'},
    {key:'callDate', label:'Date', type:'date'},
    {key:'callTime', label:'Time'},
    {key:'personRequested', label:'Person requested'},
    {key:'department', label:'Department'},
    {key:'reason', label:'Reason', type:'textarea'},
    {key:'actionRequired', label:'Action required', type:'textarea'},
    {key:'assignedTo', label:'Assigned person'},
    {key:'followUpDate', label:'Follow-up date', type:'date'},
    {key:'status', label:'Status', type:'select', options:['New','Follow-up Required','Completed','Closed']}
  ]},
  contacts: {storageKey:'secretarial:contacts', singular:'Contact', fields:[
    {key:'name', label:'Name', required:true},
    {key:'category', label:'Category', type:'select', options:['Internal','Parent / Guardian','Supplier','Government Office','Emergency Service','Partner','Other']},
    {key:'organization', label:'Organization'},
    {key:'department', label:'Department'},
    {key:'relationship', label:'Relationship'},
    {key:'phone', label:'Phone'},
    {key:'email', label:'Email'},
    {key:'notes', label:'Notes', type:'textarea'}
  ]},
  documents: {storageKey:'secretarial:documents', singular:'Document', fields:[
    {key:'title', label:'Document title', required:true},
    {key:'category', label:'Category', type:'select', options:['Student','Staff','Policy','Letter / Form','Certificate','Report','Meeting Minutes','Circular / Notice','Government Document','Compliance Document','Other']},
    {key:'owner', label:'Owner / related person'},
    {key:'description', label:'Description', type:'textarea'},
    {key:'version', label:'Version'},
    {key:'uploadedBy', label:'Uploaded by'},
    {key:'uploadDate', label:'Upload date', type:'date'},
    {key:'expiryDate', label:'Expiry date', type:'date'},
    {key:'fileName', label:'File name'},
    {key:'fileType', label:'File type'},
    {key:'access', label:'Access', type:'select', options:['Office staff','Management','Restricted']},
    {key:'status', label:'Status', type:'select', options:['Draft','Active','Expiring','Expired','Archived']},
    {key:'notes', label:'Storage or sharing notes', type:'textarea'}
  ]},
  letters: {storageKey:'secretarial:letters', singular:'Letter or certificate', fields:[
    {key:'letterType', label:'Letter type', type:'select', options:['Admission','Acceptance','Transfer','Recommendation','Attendance / Confirmation','Certificate','Warning','Parent Invitation','Proof of Enrollment']},
    {key:'title', label:'Document title', required:true},
    {key:'recipient', label:'Recipient', required:true},
    {key:'relatedStudent', label:'Related student'},
    {key:'relatedParent', label:'Related parent / guardian'},
    {key:'body', label:'Document content', type:'textarea'},
    {key:'issuedDate', label:'Issued date', type:'date'},
    {key:'preparedBy', label:'Prepared by'},
    {key:'approvedBy', label:'Approved by'},
    {key:'version', label:'Version'},
    {key:'status', label:'Status', type:'select', options:['Draft','For Review','Approved','Sent','Archived']},
    {key:'documentId', label:'Saved document ID'},
    {key:'notes', label:'Notes', type:'textarea'}
  ]},
  visitors: {storageKey:'secretarial:visitors', singular:'Visitor', fields:[
    {key:'name', label:'Visitor name', required:true},
    {key:'phone', label:'Phone'},
    {key:'organization', label:'Organization'},
    {key:'personVisited', label:'Person being visited'},
    {key:'reason', label:'Reason for visit'},
    {key:'visitDate', label:'Date', type:'date'},
    {key:'timeIn', label:'Time in', type:'datetime-local'},
    {key:'timeOut', label:'Time out', type:'datetime-local'},
    {key:'idVerification', label:'ID verification'},
    {key:'signature', label:'Signature / confirmation'},
    {key:'badgeNumber', label:'Badge number'},
    {key:'appointmentId', label:'Appointment reference'},
    {key:'status', label:'Status', type:'select', options:['Expected','Checked In','Waiting','In Progress','Checked Out','Cancelled']},
    {key:'notes', label:'Notes', type:'textarea'}
  ]},
  appointments: {storageKey:'secretarial:appointments', singular:'Appointment', fields:[
    {key:'visitor', label:'Visitor / requester', required:true},
    {key:'appointmentType', label:'Appointment type', type:'select', options:['Parent','Teacher','Headteacher','Management','Government official','External visitor','Other']},
    {key:'purpose', label:'Purpose'},
    {key:'date', label:'Date', type:'date'},
    {key:'time', label:'Time'},
    {key:'responsible', label:'Person responsible'},
    {key:'reminder', label:'Reminder'},
    {key:'status', label:'Status', type:'select', options:['Requested','Confirmed','Rescheduled','Cancelled','Completed']},
    {key:'notes', label:'Notes', type:'textarea'}
  ]},
  meetings: {storageKey:'secretarial:meetings', singular:'Meeting', fields:[
    {key:'title', label:'Meeting title', required:true},
    {key:'meetingType', label:'Meeting type', type:'select', options:['Staff','PTA','Management','Department','Parent','Board','Other']},
    {key:'date', label:'Date', type:'date'},
    {key:'time', label:'Time'},
    {key:'venue', label:'Venue'},
    {key:'chair', label:'Chair / organizer'},
    {key:'participants', label:'Participants', type:'textarea'},
    {key:'agenda', label:'Agenda', type:'textarea'},
    {key:'attendance', label:'Attendance', type:'textarea'},
    {key:'minutesStatus', label:'Minutes status', type:'select', options:['Planned','Agenda Ready','Minutes Pending','Approved','Archived']},
    {key:'decisions', label:'Decisions', type:'textarea'},
    {key:'actionItems', label:'Action items', type:'textarea'},
    {key:'followUpDate', label:'Follow-up date', type:'date'},
    {key:'notes', label:'Action items or decisions', type:'textarea'}
  ]},
  calendar: {storageKey:'secretarial:calendar', singular:'Calendar event', fields:[
    {key:'event', label:'Event', required:true},
    {key:'eventType', label:'Event type', type:'select', options:['Academic','Sports','Open Day','Prize Giving','Examination','Trip','Public Holiday','Closure','Other']},
    {key:'date', label:'Date', type:'date'},
    {key:'endDate', label:'End date', type:'date'},
    {key:'location', label:'Location'},
    {key:'participants', label:'Participants'},
    {key:'reminders', label:'Reminders'},
    {key:'status', label:'Status', type:'select', options:['Planned','Confirmed','Completed','Cancelled']},
    {key:'notes', label:'Notes', type:'textarea'}
  ]},
  requests: {storageKey:'secretarial:requests', singular:'School request', fields:[
    {key:'requestType', label:'Request type', type:'select', options:['Transfer','Leave','Letter / Certificate','Student Information','Replacement Document','Recommendation','Admission','Fee Inquiry','Complaint','General Inquiry']},
    {key:'requester', label:'Requester', required:true},
    {key:'relatedStudent', label:'Related student'},
    {key:'relatedStaff', label:'Related staff member'},
    {key:'description', label:'Description', type:'textarea'},
    {key:'submittedDate', label:'Submitted date', type:'date'},
    {key:'assignedTo', label:'Assigned to'},
    {key:'priority', label:'Priority', type:'select', options:['Low','Medium','High','Critical']},
    {key:'dueDate', label:'Due date', type:'date'},
    {key:'status', label:'Status', type:'select', options:['Submitted','Pending','In Progress','Awaiting Approval','Approved','Rejected','Completed','Closed']},
    {key:'resolution', label:'Resolution', type:'textarea'},
    {key:'comments', label:'Comments', type:'textarea'}
  ]},
  complaints: {storageKey:'secretarial:complaints', singular:'Complaint or inquiry', fields:[
    {key:'complainant', label:'Person making complaint', required:true},
    {key:'student', label:'Student involved'},
    {key:'type', label:'Complaint type'},
    {key:'description', label:'Description', type:'textarea'},
    {key:'responsible', label:'Person responsible'},
    {key:'actionTaken', label:'Action taken', type:'textarea'},
    {key:'followUpDate', label:'Follow-up date', type:'date'},
    {key:'resolution', label:'Resolution', type:'textarea'},
    {key:'status', label:'Status', type:'select', options:['New','Investigating','Awaiting Response','Resolved','Closed']}
  ]},
  tasks: {storageKey:'secretarial:tasks', singular:'Task', fields:[
    {key:'task', label:'Task title', required:true},
    {key:'description', label:'Description', type:'textarea'},
    {key:'source', label:'Created from'},
    {key:'sourceId', label:'Source record'},
    {key:'assignedTo', label:'Assigned to'},
    {key:'dueDate', label:'Due date', type:'date'},
    {key:'priority', label:'Priority', type:'select', options:['Low','Medium','High','Critical']},
    {key:'status', label:'Status', type:'select', options:['Pending','In Progress','Completed','Overdue','Cancelled']},
    {key:'comments', label:'Comments', type:'textarea'},
    {key:'completionDate', label:'Completion date', type:'date'}
  ]},
  workflow: {storageKey:'secretarial:workflow', singular:'Approval item', fields:[
    {key:'item', label:'Item', required:true},
    {key:'workflowType', label:'Workflow', type:'select', options:['Letter','Admission','Transfer','Certificate','Withdrawal','Official Request']},
    {key:'sourceId', label:'Source record'},
    {key:'submittedBy', label:'Submitted by'},
    {key:'reviewer', label:'Reviewer'},
    {key:'submittedDate', label:'Submitted date', type:'date'},
    {key:'approver', label:'Approver'},
    {key:'decisionDate', label:'Decision date', type:'date'},
    {key:'status', label:'Status', type:'select', options:['Draft','Submitted','In Review','Approved','Rejected','Completed']},
    {key:'previousStatus', label:'Previous status'},
    {key:'newStatus', label:'New status'},
    {key:'comments', label:'Comments', type:'textarea'}
  ]},
  compliance: {storageKey:'secretarial:compliance', singular:'Compliance record', fields:[
    {key:'record', label:'Record', required:true},
    {key:'category', label:'Category', type:'select', options:['School Registration','License','Certificate','Inspection','Government Correspondence','Policy','Regulatory Document','Other']},
    {key:'issuingBody', label:'Issuing body'},
    {key:'issuedDate', label:'Issued date', type:'date'},
    {key:'renewalDate', label:'Renewal date', type:'date'},
    {key:'status', label:'Status', type:'select', options:['Current','Expiring Soon','Expired','Archived']},
    {key:'notes', label:'Notes', type:'textarea'}
  ]},
  archive: {storageKey:'secretarial:archive', singular:'Archived record', fields:[
    {key:'title', label:'Record title', required:true},
    {key:'recordType', label:'Record type'},
    {key:'relatedId', label:'Related record'},
    {key:'archivedDate', label:'Archived date', type:'date'},
    {key:'retentionUntil', label:'Retention until', type:'date'},
    {key:'reason', label:'Reason for archive', type:'textarea'},
    {key:'location', label:'Storage location'},
    {key:'status', label:'Status', type:'select', options:['Archived','Review Due','Restored']},
    {key:'notes', label:'Notes', type:'textarea'}
  ]}
};

function secEsc(value){
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function secId(){ return 'sec_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,7); }
function secToday(){ return new Date().toISOString().slice(0,10); }
function secModule(key){ return SECRETARIAL_MODULES.find(m=>m.key===key); }
function secModuleAllowed(key){
  return typeof roleAllows !== 'function' || typeof secretarialPermissionKey !== 'function' || roleAllows(secretarialPermissionKey(key));
}
function secStatusClass(status){
  if(['Completed','Closed','Approved','Sent','Active','Confirmed','Current','Checked In','Checked Out','Enrolled'].includes(status)) return 'good';
  if(['Critical','Expired','Rejected','Cancelled','Overdue','Terminated'].includes(status)) return 'bad';
  if(['High','Urgent','Awaiting Response','For Review','In Review','Renewal Due','Expiring Soon','Follow-up Required','Pending','Submitted','Waitlisted'].includes(status)) return 'warn';
  return 'neutral';
}
function secFormat(value, field){
  if(!value) return '<span class="sec-muted">-</span>';
  if(field && field.type === 'date') return secEsc(fmtDate(value));
  if(field && field.type === 'datetime-local') return secEsc(fmtDateTime(value));
  if(field && field.key === 'status') return `<span class="sec-status ${secStatusClass(value)}">${secEsc(value)}</span>`;
  return secEsc(value);
}
function secModuleButtonMarkup(key, label){ return secModuleAllowed(key) ? `<button class="btn line sm" data-secretarial-open="${key}">${label || 'Open'}</button>` : ''; }
function secQuickActionMarkup(action){
  if(!secModuleAllowed(action.key)) return '';
  const module = secModule(action.key);
  const active = (module && module.page && App.page===module.page) || (App.page==='secretarial' && App.secretarialSection===action.key);
  return `<button class="btn line sm sec-quick-action${active?' active':''}" data-secretarial-action="${action.action || action.key}"><span class="sec-quick-icon">${action.ic}</span>${secEsc(action.label)}</button>`;
}

function secFirebaseStorageEnabled(){
  // Future implementation placeholder: direct Supabase uploads are disabled.
  return false;
}
function secDocumentStorageConfig(){
  const defaults = {source:secFirebaseStorageEnabled() ? 'firebase' : 'googleDrive', rootPath:'school-supporting-documents', folderUrl:'', folderName:'School supporting documents'};
  const config = Object.assign({}, defaults, (SETTINGS && SETTINGS.documentStorage) || {});
  if(!secFirebaseStorageEnabled() && config.source==='firebase') config.source='googleDrive';
  return config;
}
function secStorageSourceLabel(source){
  return {firebase:'Supabase Storage (future)', googleDrive:'Google Drive', oneDrive:'OneDrive', otherCloud:'Other cloud folder'}[source] || 'Configured folder';
}
function secSafeStoragePath(value){
  return String(value || '').trim().replace(/\\/g,'/').replace(/^\/+|\/+$/g,'').replace(/[^a-zA-Z0-9/_-]+/g,'-') || 'school-supporting-documents';
}
function secStorageRoot(){ return `secretarial-supporting-documents/${secSafeStoragePath(secDocumentStorageConfig().rootPath)}`; }
async function secUploadSupportingFile(file, key, recordId){
  // Future implementation placeholder: external folders currently use links.
  throw new Error('Direct Supabase uploads are temporarily unavailable. Select an external folder and provide its document link.');
}
function secSupportingDocumentMarkup(record){
  const docs = Array.isArray(record.supportingDocuments) ? record.supportingDocuments : [];
  const config = secDocumentStorageConfig();
  const directUpload = secFirebaseStorageEnabled() && config.source==='firebase';
  const input = directUpload ? '<input type="file" id="secSupportingFile">' : '<div class="sec-storage-note">Direct system uploads are reserved for a future subscription tier. Add the document link from the selected external folder below.</div>';
  return `<div class="sec-supporting-doc"><label>Supporting document</label><div class="sec-storage-note">${directUpload ? `Files use <b>${secEsc(config.folderName || secStorageRoot())}</b> as the configured root.` : `External folder: <b>${secEsc(config.folderName || secStorageSourceLabel(config.source))}</b>.`}</div>${input}<input type="url" id="secSupportingUrl" placeholder="External document link${directUpload ? ' (optional)' : ''}">${docs.length?`<div class="sec-supporting-list">${docs.map(doc=>`<div class="sec-supporting-item"><span>${secEsc(doc.name || 'Supporting document')}<small>${secEsc(secStorageSourceLabel(doc.source))} · ${secEsc(doc.uploadedAt ? fmtDateTime(doc.uploadedAt) : '')}</small></span>${doc.url?`<a class="edit-col-btn" href="${secEsc(doc.url)}" target="_blank" rel="noopener">Open</a>`:''}</div>`).join('')}</div>`:''}</div>`;
}

const SECRETARIAL_STATUS_FLOW = {
  admissions: {Draft:['Submitted'], Submitted:['Under Review','Interview'], 'Under Review':['Interview','Approved','Rejected','Waitlisted'], Interview:['Approved','Rejected','Waitlisted'], Waitlisted:['Approved','Rejected'], Approved:['Enrolled'], Enrolled:[]},
  requests: {Submitted:['Pending','In Progress','Awaiting Approval'], Pending:['In Progress','Awaiting Approval'], 'In Progress':['Awaiting Approval','Completed','Closed'], 'Awaiting Approval':['Approved','Rejected'], Approved:['Completed','Closed'], Rejected:['Closed'], Completed:['Closed'], Closed:[]},
  workflow: {Draft:['Submitted'], Submitted:['In Review'], 'In Review':['Approved','Rejected'], Approved:['Completed'], Rejected:['Completed'], Completed:[]},
  tasks: {Pending:['In Progress','Cancelled','Overdue'], 'In Progress':['Completed','Overdue','Cancelled'], Overdue:['In Progress','Completed','Cancelled'], Completed:[], Cancelled:[]},
  visitors: {Expected:['Checked In','Cancelled'], 'Checked In':['Waiting','In Progress','Checked Out'], Waiting:['In Progress','Checked Out'], 'In Progress':['Checked Out'], 'Checked Out':[], Cancelled:[]},
  letters: {Draft:['For Review','Archived'], 'For Review':['Approved','Archived'], Approved:['Sent','Archived'], Sent:['Archived'], Archived:[]}
};
const SECRETARIAL_APPROVER_ROLES = new Set(['Developer','Super Administrator','Administrator','Head Teacher','Head Secretary']);
function secCanApprove(){ return !!(App.session && SECRETARIAL_APPROVER_ROLES.has(App.session.role)); }
function secStatusAllowed(key, from, to){
  if(!to || !from || from===to) return true;
  const flow = SECRETARIAL_STATUS_FLOW[key];
  return !flow || !flow[from] || flow[from].includes(to);
}
function secValidateField(field, value){
  if(field.type === 'email' && value && !/^\S+@\S+\.\S+$/.test(value)) return `${field.label} must be a valid email address.`;
  if(field.key && /phone/i.test(field.key) && value && !/^[+\d][\d\s().-]{6,}$/.test(value)) return `${field.label} must be a valid phone number.`;
  return '';
}
function secDateValue(value){ return value ? new Date(value).getTime() : 0; }

async function secretarialCounts(){
  const classKeys = Array.isArray(CLASS_ORDER) ? CLASS_ORDER : [];
  const classRows = await Promise.all(classKeys.map(ck=>loadClassData(App.currentTermId, ck)));
  const teachers = await DB.get('teachers', []);
  const parents = await DB.get('parentsRegistry', {});
  const appointments = await DB.get(SECRETARIAL_WORKSPACES.appointments.storageKey, []);
  const requests = await DB.get(SECRETARIAL_WORKSPACES.requests.storageKey, []);
  const correspondence = await DB.get(SECRETARIAL_WORKSPACES.correspondence.storageKey, []);
  const documents = await DB.get(SECRETARIAL_WORKSPACES.documents.storageKey, []);
  const visitors = await DB.get(SECRETARIAL_WORKSPACES.visitors.storageKey, []);
  const staffRecords = await DB.get(SECRETARIAL_WORKSPACES.staff.storageKey, []);
  const tasks = await DB.get(SECRETARIAL_WORKSPACES.tasks.storageKey, []);
  const meetings = await DB.get(SECRETARIAL_WORKSPACES.meetings.storageKey, []);
  const calendar = await DB.get(SECRETARIAL_WORKSPACES.calendar.storageKey, []);
  const workflow = await DB.get(SECRETARIAL_WORKSPACES.workflow.storageKey, []);
  const compliance = await DB.get(SECRETARIAL_WORKSPACES.compliance.storageKey, []);
  const today = secToday();
  const upcomingLimit = new Date(Date.now()+7*86400000).toISOString().slice(0,10);
  const outstanding = rows=>rows.filter(r=>!['Completed','Closed','Resolved','Approved','Sent'].includes(r.status)).length;
  const activeTasks = tasks.filter(r=>!['Completed','Cancelled'].includes(r.status));
  return {
    students: classRows.reduce((n, rows)=>n + rows.length, 0), teachers: teachers.length + staffRecords.length,
    parents: Object.keys(parents || {}).length, appointments: appointments.filter(r=>r.date===today && r.status!=='Cancelled').length,
    requests: outstanding(requests), correspondence: outstanding(correspondence), visitors: visitors.filter(r=>String(r.timeIn||'').slice(0,10)===today || r.status==='Waiting').length,
    expiring: documents.filter(r=>r.expiryDate && r.expiryDate <= new Date(Date.now()+30*86400000).toISOString().slice(0,10) && r.status!=='Archived').length,
    overdueTasks: activeTasks.filter(r=>r.dueDate && r.dueDate < today).length,
    upcomingMeetings: meetings.filter(r=>r.date>=today && r.date<=upcomingLimit && !['Cancelled','Archived'].includes(r.status)).length,
    upcomingEvents: calendar.filter(r=>r.date>=today && r.date<=upcomingLimit && r.status!=='Cancelled').length,
    pendingApprovals: workflow.filter(r=>['Submitted','In Review','For Review'].includes(r.status)).length,
    expiringCompliance: compliance.filter(r=>r.renewalDate && r.renewalDate<=new Date(Date.now()+30*86400000).toISOString().slice(0,10) && r.status!=='Archived').length
  };
}

async function renderSecretarial(){
  const section = App.secretarialSection || 'dashboard';
  if(section !== 'dashboard' && !secModuleAllowed(section)){
    App.secretarialSection = 'dashboard';
    return renderSecretarialDashboard();
  }
  if(section === 'audit') return renderSecretarialAudit();
  if(section === 'officeReports') return renderSecretarialReports();
  if(section === 'importHistory') return renderSecretarialImportHistory();
  if(section !== 'dashboard' && SECRETARIAL_WORKSPACES[section]) return renderSecretarialWorkspace(section);
  return renderSecretarialDashboard();
}

async function secretarialGlobalSearch(query){
  query = String(query || '').trim().toLowerCase();
  if(!query) return [];
  const results = [];
  const keys = Object.keys(SECRETARIAL_WORKSPACES).filter(secModuleAllowed);
  for(const key of keys){
    const workspace = SECRETARIAL_WORKSPACES[key];
    const records = await DB.get(workspace.storageKey, []);
    records.forEach(record=>{
      const text = workspace.fields.map(field=>record[field.key] || '').join(' ').toLowerCase();
      if(text.includes(query)) results.push({key, id:record.id, type:secModule(key)?.title || workspace.singular, title:record.title || record.subject || record.applicant || record.fullName || record.name || record.task || record.item || workspace.singular, status:record.status || '—', date:record.date || record.applicationDate || record.submittedDate || record.updatedAt || ''});
    });
  }
  const parents = await DB.get('parentsRegistry', {});
  if(secModuleAllowed('parents')) Object.values(parents || {}).forEach(record=>{
    const text = [record.name, record.phone, record.email, record.address].join(' ').toLowerCase();
    if(text.includes(query)) results.push({key:'parents', id:record.id, type:'Parent records', title:record.name || 'Parent record', status:'Active', date:''});
  });
  const teachers = await DB.get('teachers', []);
  if(secModuleAllowed('staff')) teachers.forEach(record=>{
    const text = [record.name, record.teacherId, record.phone, record.email].join(' ').toLowerCase();
    if(text.includes(query)) results.push({key:'staff', id:record.teacherId || record.name, type:'Teachers', title:record.name || 'Teacher record', status:record.status || 'Active', date:''});
  });
  return results.slice(0,50);
}

async function renderSecretarialDashboard(){
  const main = document.getElementById('mainArea');
  const counts = await secretarialCounts();
  const globalResults = await secretarialGlobalSearch(App.search || '');
  const grouped = {};
  SECRETARIAL_MODULES.filter(m=>m.key!=='dashboard' && secModuleAllowed(m.key)).forEach(m=>{ (grouped[m.group] = grouped[m.group] || []).push(m); });
  main.innerHTML = `
    <div class="page-head sec-page-head">
      <div><div class="sec-eyebrow">Administration / Office Operations</div><h1>Secretarial Office</h1><div class="meta">Central workspace for records, reception, correspondence, requests and compliance.</div></div>
      <div class="head-actions"><span class="sec-coverage">Office operations</span></div>
    </div>
    <div class="sec-intro"><div><h2>Start with the office queue</h2><p>Use the existing school records as dependencies, then capture the work that happens around them in one shared office register.</p></div><div class="sec-intro-note">Access is controlled by role. Secretary, Senior Secretary and Head Secretary roles are available in User Management.</div></div>
    ${App.search && App.search.trim() ? `<div class="panel sec-global-results"><div class="sec-panel-heading"><div><h2>Search results</h2><div class="panel-sub">${globalResults.length} matching record${globalResults.length===1?'':'s'}</div></div></div><div class="sec-search-results">${globalResults.map(result=>`<button class="sec-search-result" data-secretarial-search-open="${secEsc(result.key)}"><span><b>${secEsc(result.title)}</b><small>${secEsc(result.type)}${result.status?' · '+secEsc(result.status):''}</small></span><span>&rarr;</span></button>`).join('') || '<div class="empty-note">No matching records found.</div>'}</div></div>` : ''}
    <div class="stat-grid sec-stat-grid">
      <div class="stat-card sec-stat-critical"><div class="label">Students on roll</div><div class="value">${counts.students}</div><button class="sec-stat-link" data-secretarial-open="studentRecords">Open records</button></div>
      <div class="stat-card sec-stat-blue"><div class="label">Staff records</div><div class="value">${counts.teachers}</div><button class="sec-stat-link" data-secretarial-open="staff">Open directory</button></div>
      <div class="stat-card sec-stat-gold"><div class="label">Parent / guardian records</div><div class="value">${counts.parents}</div><button class="sec-stat-link" data-secretarial-open="parents">Open directory</button></div>
      <div class="stat-card sec-stat-green"><div class="label">Today's appointments</div><div class="value">${counts.appointments}</div><button class="sec-stat-link" data-secretarial-open="appointments">Open reception</button></div>
      <div class="stat-card sec-stat-blue"><div class="label">Outstanding requests</div><div class="value">${counts.requests}</div><button class="sec-stat-link" data-secretarial-open="requests">Open queue</button></div>
      <div class="stat-card sec-stat-red"><div class="label">Unresolved correspondence</div><div class="value">${counts.correspondence}</div><button class="sec-stat-link" data-secretarial-open="correspondence">Open register</button></div>
      <div class="stat-card sec-stat-purple"><div class="label">Documents due within 30 days</div><div class="value">${counts.expiring}</div><button class="sec-stat-link" data-secretarial-open="documents">Review documents</button></div>
      <div class="stat-card sec-stat-blue"><div class="label">Overdue tasks</div><div class="value">${counts.overdueTasks}</div><button class="sec-stat-link" data-secretarial-open="tasks">Open tasks</button></div>
      <div class="stat-card sec-stat-gold"><div class="label">Pending approvals</div><div class="value">${counts.pendingApprovals}</div><button class="sec-stat-link" data-secretarial-open="workflow">Review queue</button></div>
      <div class="stat-card sec-stat-green"><div class="label">Meetings this week</div><div class="value">${counts.upcomingMeetings}</div><button class="sec-stat-link" data-secretarial-open="meetings">Open meetings</button></div>
      <div class="stat-card sec-stat-critical"><div class="label">Events this week</div><div class="value">${counts.upcomingEvents}</div><button class="sec-stat-link" data-secretarial-open="calendar">Open calendar</button></div>
    </div>
    <div class="panel sec-quick-panel"><div class="sec-panel-heading"><div><h2>Quick actions</h2><div class="panel-sub">Common first steps for the morning office queue.</div></div></div><div class="sec-quick-actions">
      ${SECRETARIAL_QUICK_ACTIONS.filter(action=>secModuleAllowed(action.key)).map(secQuickActionMarkup).join('')}
    </div></div>
    ${Object.entries(grouped).map(([group, modules])=>`<section class="sec-module-group"><div class="sec-group-heading"><div><h2>${secEsc(group)}</h2><div class="panel-sub">${modules.length} tool${modules.length===1?'':'s'}</div></div></div><div class="sec-module-grid">${modules.map(m=>{ const active = App.page==='secretarial' && App.secretarialSection===m.key; return `
      <article class="sec-module-card${active?' active':''}"><div class="sec-card-top"><span class="sec-priority ${m.priority.toLowerCase()}">${secEsc(m.priority)}</span>${m.page?'<span class="sec-dependency">Existing module</span>':m.audit?'<span class="sec-dependency">System log</span>':'<span class="sec-dependency">Office register</span>'}</div><h3>${secEsc(m.title)}</h3><p>${secEsc(m.description)}</p><div class="sec-card-actions">${secModuleButtonMarkup(m.key,m.page?'Open module':m.audit?'View activity':m.internal?'View reports':'Open workspace')}</div></article>`}).join('')}</div></section>`).join('')}
  `;
  wireSecretarialOpeners();
  document.querySelectorAll('[data-secretarial-search-open]').forEach(el=>el.onclick=()=>{
    const key = el.dataset.secretarialSearchOpen;
    const module = secModule(key);
    App.search=''; App.secretarialSearch=''; App.secretarialSection=key;
    if(module && module.page) goPage(module.page); else goPage('secretarial');
  });
}

function wireSecretarialOpeners(){
  document.querySelectorAll('[data-secretarial-open]').forEach(el=>el.addEventListener('click',()=>{
    const key = el.dataset.secretarialOpen;
    if(!secModuleAllowed(key)) return;
    const module = secModule(key);
    if(!module) return;
    if(module.page){ App.secretarialSection = 'dashboard'; goPage(module.page); return; }
    App.secretarialSection = module.audit ? 'audit' : key;
    goPage('secretarial');
  }));
  document.querySelectorAll('[data-secretarial-action]').forEach(el=>el.addEventListener('click',()=>openSecretarialQuickAction(el.dataset.secretarialAction)));
}

async function openSecretarialQuickAction(actionKey){
  const action = SECRETARIAL_QUICK_ACTIONS.find(item=>item.action===actionKey || item.key===actionKey);
  if(!action) return;
  if(!secModuleAllowed(action.key)) return;
  App.secretarialSection = action.key;
  App.secretarialNavExpanded = true;
  if(action.key==='studentRecords'){
    await goPage('enrollment');
    if(typeof openEnrollmentModal==='function') openEnrollmentModal(App.currentClass && CLASS_ORDER.includes(App.currentClass) ? App.currentClass : 'GRADE 1', null, renderEnrollment);
    return;
  }
  if(action.key==='parents'){
    await goPage('parents');
    openSecretarialParentModal();
    return;
  }
  const module = secModule(action.key);
  if(!module) return;
  if(['officeReports','importHistory'].includes(action.key)){
    await goPage('secretarial');
    return;
  }
  App.secretarialDraft = action.key==='letters' ? { letterType: actionKey==='newCertificate' ? 'Certificate' : 'Admission' } : {};
  App.secretarialSection = module.audit ? 'audit' : action.key;
  await goPage(module.page || 'secretarial');
  if(!module.page) openSecretarialRecordModal(action.key);
}

async function openSecretarialParentModal(){
  const parents = await DB.get('parentsRegistry', {});
  const parent = {name:'', phone:'', relationship:'Guardian', address:'', email:'', notes:''};
  document.getElementById('modalCard').className = 'modal';
  document.getElementById('modalCard').innerHTML = `
    <div class="modal-head"><div><h3>Add parent or guardian</h3><div class="sub">Parent directory</div></div><button class="modal-close" id="spClose">&times;</button></div>
    <div class="modal-body"><div class="field-grid">
      <div class="field"><label>Name *</label><input id="spName"></div>
      <div class="field"><label>Phone</label><input id="spPhone"></div>
      <div class="field"><label>Relationship</label><select id="spRelationship">${['Guardian','Mother','Father','Grandparent','Sibling','Other'].map(item=>`<option>${item}</option>`).join('')}</select></div>
      <div class="field"><label>Email</label><input type="email" id="spEmail"></div>
      <div class="field sec-field-wide"><label>Address</label><input id="spAddress"></div>
      <div class="field sec-field-wide"><label>Notes</label><textarea id="spNotes" rows="3"></textarea></div>
    </div><div id="spError" class="sec-modal-error" style="display:none"></div><div class="modal-actions"><button class="btn line sm" id="spCancel">Cancel</button><button class="btn sm" id="spSave">Save parent</button></div></div>`;
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('spClose').onclick = closeModal;
  document.getElementById('spCancel').onclick = closeModal;
  document.getElementById('spSave').onclick = async()=>{
    parent.name = document.getElementById('spName').value.trim();
    parent.phone = document.getElementById('spPhone').value.trim();
    parent.relationship = document.getElementById('spRelationship').value;
    parent.email = document.getElementById('spEmail').value.trim();
    parent.address = document.getElementById('spAddress').value.trim();
    parent.notes = document.getElementById('spNotes').value.trim();
    const error = document.getElementById('spError');
    if(!parent.name){ error.textContent='Name is required.'; error.style.display='block'; return; }
    if(parent.email && !/^\S+@\S+\.\S+$/.test(parent.email)){ error.textContent='Enter a valid email address.'; error.style.display='block'; return; }
    const key = parentDedupeKey(parent.name, parent.phone);
    const existing = parents[key];
    if(existing){ Object.assign(existing, parent); }
    else parents[key] = Object.assign({id:key, linkedPupils:[], createdAt:Date.now()}, parent);
    await DB.set('parentsRegistry', parents);
    await logAction(`${existing?'Updated':'Added'} parent record for ${parent.name}`);
    closeModal(); renderParents();
  };
}

async function secCreateFollowUpTask(key, record, workspace){
  const sourceFields = [record.actionRequired, record.resolution, record.followUpDate, record.deadline, record.dueDate, record.actionItems];
  const taskSources = ['requests','complaints','calls','correspondence','meetings'];
  if((!sourceFields.some(Boolean) && !taskSources.includes(key)) || ['tasks','workflow'].includes(key)) return;
  if(['Completed','Closed','Approved','Sent','Cancelled'].includes(record.status)) return;
  const tasks = await DB.get(SECRETARIAL_WORKSPACES.tasks.storageKey, []);
  if(tasks.some(task=>task.sourceId===record.id && !['Completed','Cancelled'].includes(task.status))) return;
  const detail = record.actionRequired || record.actionItems || `Follow up on ${workspace.singular.toLowerCase()}.`;
  const dueDate = record.followUpDate || record.deadline || record.dueDate || '';
  tasks.unshift({id:secId(), task:`Follow up: ${workspace.singular}`, description:detail, source:key, sourceId:record.id, assignedTo:record.assignedTo || record.responsible || '', dueDate, priority:record.priority || 'Medium', status:'Pending', createdAt:Date.now(), createdBy:App.session ? App.session.name : 'Unknown'});
  await DB.set(SECRETARIAL_WORKSPACES.tasks.storageKey, tasks);
  await logAction(`Created follow-up task for ${workspace.singular.toLowerCase()}`);
}

async function secCreateWorkflowItem(key, record, workspace){
  if(!['Awaiting Approval','For Review','Submitted'].includes(record.status) || key==='workflow') return;
  const items = await DB.get(SECRETARIAL_WORKSPACES.workflow.storageKey, []);
  if(items.some(item=>item.sourceId===record.id && !['Completed','Rejected'].includes(item.status))) return;
  items.unshift({id:secId(), item:`Review ${workspace.singular.toLowerCase()}`, workflowType:key==='letters'?'Letter':key==='admissions'?'Admission':'Official Request', sourceId:record.id, submittedBy:App.session ? App.session.name : 'Unknown', submittedDate:secToday(), status:'Submitted', previousStatus:'', newStatus:record.status, comments:'', createdAt:Date.now()});
  await DB.set(SECRETARIAL_WORKSPACES.workflow.storageKey, items);
  const notifications = await DB.get('notifications', []);
  notifications.unshift({id:secId(), text:`Approval required: ${workspace.singular}`, title:'Approval required', body:`${workspace.singular} is waiting for review.`, ts:Date.now(), read:false, source:'secretarial', sourceId:record.id});
  await DB.set('notifications', notifications);
  await logAction(`Submitted ${workspace.singular.toLowerCase()} for approval`);
}

async function secApplyWorkflowDecision(workflowRecord){
  if(!workflowRecord || !workflowRecord.sourceId || !['Approved','Rejected','Completed'].includes(workflowRecord.status)) return;
  const sourceKey = {
    Admission:'admissions',
    Letter:'letters',
    Certificate:'letters',
    Transfer:'requests',
    Withdrawal:'requests',
    'Official Request':'requests'
  }[workflowRecord.workflowType];
  const workspace = sourceKey && SECRETARIAL_WORKSPACES[sourceKey];
  if(!workspace) return;
  const records = await DB.get(workspace.storageKey, []);
  const source = records.find(record=>record.id===workflowRecord.sourceId);
  if(!source) return;
  const nextStatus = workflowRecord.status==='Rejected' ? 'Rejected' : workflowRecord.status==='Approved' ? 'Approved' : source.status;
  if(nextStatus && workspace.fields.some(field=>field.key==='status' && field.options.includes(nextStatus))) source.status = nextStatus;
  source.approvedBy = workflowRecord.approver || workflowRecord.reviewer || (App.session && App.session.name) || '';
  source.approvedAt = workflowRecord.decisionDate || secToday();
  source.workflowId = workflowRecord.id;
  if(sourceKey==='admissions' && source.status==='Approved' && !source.admissionNo){
    const year = (SETTINGS && SETTINGS.academicYear) || new Date().getFullYear();
    const used = records.map(record=>String(record.admissionNo || '')).filter(value=>value.startsWith(`ADM-${year}-`)).map(value=>parseInt(value.split('-').pop(),10)).filter(Number.isFinite);
    source.admissionNo = `ADM-${year}-${String((used.length ? Math.max(...used) : 0)+1).padStart(4,'0')}`;
  }
  source.updatedAt = Date.now();
  await DB.set(workspace.storageKey, records);
  await logAction(`${source.status==='Rejected'?'Rejected':'Approved'} ${workspace.singular.toLowerCase()} from workflow`);
}

async function secretarialEnrollAdmission(recordId){
  const records = await DB.get(SECRETARIAL_WORKSPACES.admissions.storageKey, []);
  const admission = records.find(record=>record.id===recordId);
  if(!admission || admission.status!=='Approved') return;
  const classKey = CLASS_ORDER.includes(admission.classApplied) ? admission.classApplied : (App.currentClass && CLASS_ORDER.includes(App.currentClass) ? App.currentClass : 'GRADE 1');
  await goPage('enrollment');
  openEnrollmentModal(classKey, null, async()=>{
    const latest = await DB.get(SECRETARIAL_WORKSPACES.admissions.storageKey, []);
    const source = latest.find(record=>record.id===recordId);
    if(source){
      source.status = 'Enrolled';
      source.enrolledAt = new Date().toISOString();
      source.updatedAt = Date.now();
      await DB.set(SECRETARIAL_WORKSPACES.admissions.storageKey, latest);
      await logAction(`Enrolled admission for ${source.applicant || 'applicant'}`);
    }
  }, {
    name: admission.applicant || '',
    admNo: admission.admissionNo || '',
    guardianName: admission.guardian || '',
    guardianPhone: admission.phone || '',
    joinedDate: secToday()
  });
}

async function secretarialPrintRecord(key, recordId){
  const workspace = SECRETARIAL_WORKSPACES[key];
  const records = await DB.get(workspace.storageKey, []);
  const record = records.find(item=>item.id===recordId);
  if(!record) return;
  const module = secModule(key);
  const content = workspace.fields.filter(field=>record[field.key]!==undefined && record[field.key]!=='').map(field=>`<tr><th class="left">${secEsc(field.label)}</th><td class="left">${secFormat(record[field.key],field)}</td></tr>`).join('');
  Export.printSection(`<h1>${secEsc(module ? module.title : workspace.singular)}</h1><div class="meta">${secEsc(SETTINGS.schoolName)} &middot; ${secToday()}</div><table><tbody>${content}</tbody></table>`, module ? module.title : workspace.singular, 'portrait');
  await logAction(`Printed ${workspace.singular.toLowerCase()}`);
}

function secLetterTemplate(type, recipient){
  const school = SETTINGS.schoolName || 'School';
  const date = secToday();
  const subject = type === 'Certificate' ? 'Certificate' : `${type || 'Official'} letter`;
  return `${school}\n\nDate: ${date}\n\nTo: ${recipient || ''}\n\nSubject: ${subject}\n\nDear Sir/Madam,\n\n[Enter the approved document content here.]\n\nYours faithfully,\n\n${SETTINGS.headTeacher || 'Headteacher'}\n${school}`;
}

async function renderSecretarialWorkspace(key){
  const main = document.getElementById('mainArea');
  const workspace = SECRETARIAL_WORKSPACES[key];
  const module = secModule(key);
  const records = await DB.get(workspace.storageKey, []);
  const query = (App.secretarialSearch || '').trim().toLowerCase();
  const includeArchived = !!App.secretarialIncludeArchived;
  App.secretarialStatusFilters = App.secretarialStatusFilters || {};
  const statusFilter = App.secretarialStatusFilters[key] || '';
  const statusField = workspace.fields.find(field=>field.key==='status');
  const filtered = records.filter(record=>{
    if(!includeArchived && record.archived) return false;
    if(statusFilter && record.status!==statusFilter) return false;
    if(!query) return true;
    return workspace.fields.some(field=>String(record[field.key] || '').toLowerCase().includes(query));
  });
  App.secretarialPageState = App.secretarialPageState || {};
  const pageState = App.secretarialPageState[key] = App.secretarialPageState[key] || {page:1, pageSize:20};
  const totalPages = Math.max(1, Math.ceil(filtered.length/pageState.pageSize));
  pageState.page = Math.min(Math.max(1, pageState.page), totalPages);
  const pageRows = filtered.slice((pageState.page-1)*pageState.pageSize, pageState.page*pageState.pageSize);
  const columns = workspace.fields.slice(0, 6);
  if(statusField && !columns.includes(statusField)) columns[columns.length-1] = statusField;
  const supportsBulk = typeof BulkExcel!=='undefined' && key!=='schoolProfile';
  const bulkActions = supportsBulk ? '<button class="btn line sm" id="secBulkImportBtn">Bulk import</button><button class="btn line sm" id="secTemplateBtn">Template</button><button class="btn line sm" id="secExportBtn">Export Excel</button>' : '';
  main.innerHTML = `
    <div class="page-head sec-page-head"><div><div class="sec-eyebrow">Secretarial Office / ${secEsc(module.group)}</div><h1>${secEsc(module.title)}</h1><div class="meta">${secEsc(module.description)}</div></div><div class="head-actions"><button class="btn line sm" id="secBackBtn">Back to Secretarial</button>${bulkActions}<button class="btn sm" id="secAddBtn">Add ${secEsc(workspace.singular)}</button></div></div>
    <div class="sec-workspace-toolbar"><label class="sec-search"><span>Search</span><input id="secSearchInput" value="${secEsc(App.secretarialSearch || '')}" placeholder="Search this register"></label>${statusField?`<label class="sec-status-filter"><span>Status</span><select id="secStatusFilter"><option value="">All</option>${statusField.options.map(option=>`<option value="${secEsc(option)}" ${statusFilter===option?'selected':''}>${secEsc(option)}</option>`).join('')}</select></label>`:''}<label class="sec-archive-toggle"><input type="checkbox" id="secArchivedToggle" ${includeArchived?'checked':''}> Show archived</label><span class="sec-record-count">${filtered.length} visible record${filtered.length===1?'':'s'}</span></div>
    <div class="panel"><div class="table-wrap"><table class="sec-table"><thead><tr>${columns.map(field=>`<th class="left">${secEsc(field.label)}</th>`).join('')}<th>Actions</th></tr></thead><tbody>${pageRows.map(record=>`<tr class="${record.archived?'sec-archived-row':''}">${columns.map(field=>`<td class="${field.key==='status'?'sec-status-cell':''}">${secFormat(record[field.key],field)}</td>`).join('')}<td><div class="sec-row-actions"><button class="edit-col-btn" data-secretarial-edit="${secEsc(record.id)}">Edit</button>${key==='admissions' && record.status==='Approved'?`<button class="edit-col-btn" data-secretarial-enroll="${secEsc(record.id)}">Enroll</button>`:''}${['letters','documents','correspondence','visitors','appointments','meetings','requests'].includes(key)?`<button class="edit-col-btn" data-secretarial-print="${secEsc(record.id)}">Print</button>`:''}<button class="edit-col-btn" data-secretarial-archive="${secEsc(record.id)}">${record.archived?'Restore':'Archive'}</button></div></td></tr>`).join('') || `<tr><td colspan="${columns.length+1}" class="sec-empty-cell">No records yet. Add the first ${secEsc(workspace.singular.toLowerCase())} to start the register.</td></tr>`}</tbody></table></div><div class="sec-pagination"><span>Page ${pageState.page} of ${totalPages}</span><select id="secPageSize"><option value="10" ${pageState.pageSize===10?'selected':''}>10 / page</option><option value="20" ${pageState.pageSize===20?'selected':''}>20 / page</option><option value="50" ${pageState.pageSize===50?'selected':''}>50 / page</option></select><button class="btn line sm" id="secPrevPage" ${pageState.page<=1?'disabled':''}>Prev</button><button class="btn line sm" id="secNextPage" ${pageState.page>=totalPages?'disabled':''}>Next</button></div></div>
  `;
  document.getElementById('secBackBtn').onclick = ()=>{ App.secretarialSection='dashboard'; renderSecretarial(); };
  document.getElementById('secAddBtn').onclick = ()=>openSecretarialRecordModal(key);
  if(supportsBulk){
    document.getElementById('secBulkImportBtn').onclick = ()=>BulkExcel.open(key,()=>renderSecretarialWorkspace(key));
    document.getElementById('secTemplateBtn').onclick = ()=>BulkExcel.downloadTemplate(key);
    document.getElementById('secExportBtn').onclick = ()=>BulkExcel.exportWorkspace(key,filtered);
  }
  document.getElementById('secSearchInput').oninput = e=>{
    const input = e.target;
    const value = input.value;
    rerenderPreservingInput(input, ()=>{ App.secretarialSearch = value; pageState.page = 1; return renderSecretarialWorkspace(key); }, '#secSearchInput');
  };
  optionalChangeTarget('secArchivedToggle').onchange = e=>{ App.secretarialIncludeArchived = e.target.checked; renderSecretarialWorkspace(key); };
  const statusControl = document.getElementById('secStatusFilter');
  if(statusControl) statusControl.onchange = e=>{ App.secretarialStatusFilters[key] = e.target.value; pageState.page=1; renderSecretarialWorkspace(key); };
  optionalChangeTarget('secPageSize').onchange = e=>{ pageState.pageSize=+e.target.value; pageState.page=1; renderSecretarialWorkspace(key); };
  document.getElementById('secPrevPage').onclick = ()=>{ pageState.page--; renderSecretarialWorkspace(key); };
  document.getElementById('secNextPage').onclick = ()=>{ pageState.page++; renderSecretarialWorkspace(key); };
  document.querySelectorAll('[data-secretarial-edit]').forEach(el=>el.onclick=()=>openSecretarialRecordModal(key,el.dataset.secretarialEdit));
  document.querySelectorAll('[data-secretarial-print]').forEach(el=>el.onclick=()=>secretarialPrintRecord(key,el.dataset.secretarialPrint));
  document.querySelectorAll('[data-secretarial-enroll]').forEach(el=>el.onclick=()=>secretarialEnrollAdmission(el.dataset.secretarialEnroll));
  document.querySelectorAll('[data-secretarial-archive]').forEach(el=>el.onclick=async()=>{
    const record = records.find(item=>item.id===el.dataset.secretarialArchive); if(!record) return;
    record.archived = !record.archived; record.archivedAt = record.archived ? new Date().toISOString() : null;
    await DB.set(workspace.storageKey, records); await logAction(`${record.archived?'Archived':'Restored'} ${workspace.singular.toLowerCase()}`); renderSecretarialWorkspace(key);
  });
}

async function renderSecretarialReports(){
  if(typeof renderSecretarialReportsCenter==='function') return renderSecretarialReportsCenter();
  const main = document.getElementById('mainArea');
  const rows = [];
  for(const [key, workspace] of Object.entries(SECRETARIAL_WORKSPACES)){
    const records = await DB.get(workspace.storageKey, []);
    const active = records.filter(record=>!record.archived);
    const pending = records.filter(record=>record.status && !['Completed','Closed','Approved','Sent','Archived','Cancelled','Checked Out'].includes(record.status));
    rows.push({name:secModule(key)?.title || workspace.singular, total:records.length, active:active.length, pending:pending.length, archived:records.filter(record=>record.archived).length});
  }
  const tableRows = rows.map(row=>'<tr><td class="left">'+secEsc(row.name)+'</td><td class="num">'+row.total+'</td><td class="num">'+row.active+'</td><td class="num">'+row.pending+'</td><td class="num">'+row.archived+'</td></tr>').join('');
  main.innerHTML = '<div class="page-head sec-page-head"><div><div class="sec-eyebrow">Secretarial Office / Office Administration</div><h1>Office Reports</h1><div class="meta">Live register totals and open workload across the office.</div></div><div class="head-actions"><button class="btn line sm" id="secReportsBack">Back to Secretarial</button><button class="btn line sm" id="secReportsExcel">Export Excel</button><button class="btn sm" id="secReportsPrint">Print</button></div></div><div class="panel"><div class="table-wrap"><table class="sec-table"><thead><tr><th class="left">Register</th><th>Total</th><th>Active</th><th>Open</th><th>Archived</th></tr></thead><tbody>'+tableRows+'</tbody></table></div></div>';
  document.getElementById('secReportsBack').onclick = ()=>{ App.secretarialSection='dashboard'; renderSecretarial(); };
  document.getElementById('secReportsExcel').onclick = ()=> Export.toExcel(['Register','Total','Active','Open','Archived'], rows.map(row=>[row.name,row.total,row.active,row.pending,row.archived]), 'Secretarial_Office_Report', 'Office Reports');
  document.getElementById('secReportsPrint').onclick = ()=> Export.printSection('<h1>Office Reports</h1><div class="meta">'+secEsc(SETTINGS.schoolName)+' &middot; '+secToday()+'</div><table><thead><tr><th class="left">Register</th><th>Total</th><th>Active</th><th>Open</th><th>Archived</th></tr></thead><tbody>'+tableRows+'</tbody></table>', 'Office Reports', 'landscape');
}

async function renderSecretarialImportHistory(){
  const main = document.getElementById('mainArea');
  const history = await DB.get('secretarial:bulkImportHistory',[]);
  const rows = Array.isArray(history) ? history : [];
  main.innerHTML = '<div class="page-head sec-page-head"><div><div class="sec-eyebrow">Secretarial Office / Security & Audit</div><h1>Bulk Import History</h1><div class="meta">Workbook imports and their validation outcomes.</div></div><div class="head-actions"><button class="btn line sm" id="secImportHistoryBack">Back to Secretarial</button></div></div><div class="panel"><div class="table-wrap"><table class="sec-table"><thead><tr><th class="left">Date</th><th class="left">Register</th><th class="left">Workbook</th><th>Mode</th><th>Total</th><th>Created</th><th>Updated</th><th>Rejected</th><th>Status</th><th class="left">Uploaded by</th></tr></thead><tbody>'+(rows.map(row=>'<tr><td class="left">'+secEsc(fmtDateTime(row.date))+'</td><td class="left">'+secEsc(row.register || row.module)+'</td><td class="left">'+secEsc(row.filename)+'</td><td>'+secEsc(row.mode)+'</td><td>'+secEsc(row.total)+'</td><td>'+secEsc(row.created)+'</td><td>'+secEsc(row.updated)+'</td><td>'+secEsc(row.rejected)+'</td><td>'+secEsc(row.status)+'</td><td class="left">'+secEsc(row.uploadedBy)+'</td></tr>').join('') || '<tr><td colspan="10" class="sec-empty-cell">No workbook imports have been recorded.</td></tr>')+'</tbody></table></div></div>';
  document.getElementById('secImportHistoryBack').onclick = ()=>{ App.secretarialSection='dashboard'; renderSecretarial(); };
}

async function renderSecretarialAudit(){
  const main = document.getElementById('mainArea');
  const logs = await DB.get('logs', []);
  const query = (App.secretarialAuditSearch || '').trim().toLowerCase();
  const filteredLogs = logs.filter(log=>!query || [log.user,log.role,log.msg].join(' ').toLowerCase().includes(query)).slice(0,200);
  main.innerHTML = `
    <div class="page-head sec-page-head"><div><div class="sec-eyebrow">Secretarial Office / Security & Audit</div><h1>Activity & Audit Log</h1><div class="meta">Record of edits, generated documents, approvals and other tracked actions.</div></div><div class="head-actions"><button class="btn line sm" id="secAuditBack">Back to Secretarial</button></div></div>
    <div class="panel"><div class="sec-workspace-toolbar"><label class="sec-search"><span>Search</span><input id="secAuditSearch" value="${secEsc(App.secretarialAuditSearch || '')}" placeholder="Search activity"></label><span class="sec-record-count">${filteredLogs.length} result${filteredLogs.length===1?'':'s'}</span></div><div class="table-wrap"><table class="sec-table"><thead><tr><th class="left">Date and time</th><th class="left">User</th><th>Role</th><th class="left">Activity</th></tr></thead><tbody>${filteredLogs.map(log=>`<tr><td class="left">${secEsc(fmtDateTime(log.ts))}</td><td class="left">${secEsc(log.user)}</td><td>${secEsc(log.role)}</td><td class="left">${secEsc(log.msg)}</td></tr>`).join('') || `<tr><td colspan="4" class="sec-empty-cell">No activity recorded yet.</td></tr>`}</tbody></table></div></div>
  `;
  document.getElementById('secAuditBack').onclick = ()=>{ App.secretarialSection='dashboard'; renderSecretarial(); };
  document.getElementById('secAuditSearch').oninput = e=>{ const input=e.target; const value=input.value; rerenderPreservingInput(input, ()=>{ App.secretarialAuditSearch=value; return renderSecretarialAudit(); }, '#secAuditSearch'); };
}

function openSecretarialRecordModal(key, recordId){
  const workspace = SECRETARIAL_WORKSPACES[key];
  const recordsPromise = DB.get(workspace.storageKey, []);
  recordsPromise.then(records=>{
    const current = records.find(record=>record.id===recordId) || {};
    const draft = App.secretarialDraft || {};
    App.secretarialDraft = null;
    document.getElementById('modalCard').className = 'modal wide';
    document.getElementById('modalCard').innerHTML = `
      <div class="modal-head"><div><h3>${recordId?'Edit':'Add'} ${secEsc(workspace.singular)}</h3><div class="sub">Secretarial Office register</div></div><button class="modal-close" id="secModalClose">&times;</button></div>
      <div class="modal-body"><div class="field-grid">${workspace.fields.map(field=>{
        const value = current[field.key] !== undefined ? current[field.key] : (draft[field.key] || '');
        if(field.type === 'textarea') return `<div class="field sec-field-wide"><label>${secEsc(field.label)}${field.required?' *':''}</label><textarea id="secField_${field.key}" rows="3">${secEsc(value)}</textarea></div>`;
        if(field.type === 'select') return `<div class="field"><label>${secEsc(field.label)}${field.required?' *':''}</label><select id="secField_${field.key}">${field.options.map(option=>`<option value="${secEsc(option)}" ${value===option?'selected':''}>${secEsc(option)}</option>`).join('')}</select></div>`;
        return `<div class="field"><label>${secEsc(field.label)}${field.required?' *':''}</label><input id="secField_${field.key}" type="${field.type || 'text'}" value="${secEsc(value)}"></div>`;
      }).join('')}</div><div class="empty-note">Use the linked academic modules for student, staff, attendance, examination and report details. This register stores the office action around them.</div><div id="secModalError" class="sec-modal-error" style="display:none"></div><div class="modal-actions"><button class="btn line sm" id="secModalCancel">Cancel</button><button class="btn sm" id="secModalSave">Save record</button></div></div>`;
    const secFieldGrid = document.querySelector('#modalCard .field-grid');
    if(secFieldGrid) secFieldGrid.insertAdjacentHTML('beforeend', secSupportingDocumentMarkup(current));
    document.getElementById('modalBackdrop').classList.add('open');
    document.getElementById('secModalClose').onclick = closeModal;
    document.getElementById('secModalCancel').onclick = closeModal;
      document.getElementById('secModalSave').onclick = async()=>{
      const next = Object.assign({}, current);
      const previousStatus = current.status || '';
      let validationError = '';
      for(const field of workspace.fields){
        const value = document.getElementById(`secField_${field.key}`).value.trim();
        if(field.required && !value) validationError = `${field.label} is required.`;
        if(!validationError) validationError = secValidateField(field, value);
        next[field.key] = value;
      }
      if(validationError){ const error=document.getElementById('secModalError'); error.textContent=validationError; error.style.display='block'; return; }
      if(!secStatusAllowed(key, previousStatus, next.status)){ const error=document.getElementById('secModalError'); error.textContent=`${previousStatus} cannot move directly to ${next.status}.`; error.style.display='block'; return; }
      if(next.status==='Approved' && previousStatus!=='Approved' && !secCanApprove()){ const error=document.getElementById('secModalError'); error.textContent='Only an authorised approver can approve this record.'; error.style.display='block'; return; }
      if(key==='letters' && !next.body) next.body = secLetterTemplate(next.letterType, next.recipient);
      const supportingFile = document.getElementById('secSupportingFile') && document.getElementById('secSupportingFile').files[0];
      const supportingUrl = document.getElementById('secSupportingUrl') ? document.getElementById('secSupportingUrl').value.trim() : '';
      const storageConfig = secDocumentStorageConfig();
      if(supportingFile && (!secFirebaseStorageEnabled() || storageConfig.source!=='firebase')){ const error=document.getElementById('secModalError'); error.textContent='Direct Supabase uploads are temporarily unavailable. Add the document link for the selected external folder instead.'; error.style.display='block'; return; }
      if(!next.id){ next.id = secId(); next.createdAt = Date.now(); next.createdBy = App.session ? App.session.name : 'Unknown'; records.unshift(next); }
      else { const existingIndex = records.findIndex(record=>record.id===next.id); if(existingIndex>=0) records[existingIndex] = next; }
      const supportingDocuments = Array.isArray(next.supportingDocuments) ? next.supportingDocuments.slice() : [];
      if(supportingFile){
        try { supportingDocuments.push(await secUploadSupportingFile(supportingFile, key, next.id)); }
        catch(error){ const errorEl=document.getElementById('secModalError'); errorEl.textContent=error.message || 'The supporting document could not be uploaded.'; errorEl.style.display='block'; return; }
      }
      if(supportingUrl) supportingDocuments.push({id:secId(), name:supportingFile ? supportingFile.name : 'External supporting document', type:supportingFile ? (supportingFile.type || '') : 'link', source:storageConfig.source, folderUrl:storageConfig.folderUrl || '', url:supportingUrl, uploadedAt:new Date().toISOString(), uploadedBy:App.session ? App.session.name : 'Unknown'});
      next.supportingDocuments = supportingDocuments;
      next.updatedAt = Date.now();
      if(previousStatus!==next.status){
        next.statusHistory = Array.isArray(next.statusHistory) ? next.statusHistory : [];
        next.statusHistory.push({from:previousStatus || null, to:next.status, at:new Date().toISOString(), by:App.session ? App.session.name : 'Unknown'});
      }
      await DB.set(workspace.storageKey, records);
      if(key==='workflow') await secApplyWorkflowDecision(next);
      await secCreateFollowUpTask(key, next, workspace);
      await secCreateWorkflowItem(key, next, workspace);
      await logAction(`${recordId?'Updated':'Created'} ${workspace.singular.toLowerCase()}`);
      closeModal(); renderSecretarialWorkspace(key);
    };
  });
}
