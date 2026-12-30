const SECRETARIAL_REPORT_CATEGORIES = [
  'Student Reports','Parent & Guardian Reports','Admission Reports','Staff Reports',
  'Correspondence Reports','Communication Reports','Call Reports','Document Reports',
  'Letter & Certificate Reports','Visitor Reports','Appointment Reports','Meeting Reports',
  'Request & Complaint Reports','Task & Workflow Reports','Examination Reports',
  'Attendance Reports','Inventory Reports','Asset Reports','Contact Reports',
  'Compliance Reports','Archive Reports','System & Audit Reports','Analytical Reports'
];

const SECRETARIAL_REPORT_SOURCE_LABELS = {
  students:'Students', parents:'Parents / Guardians', admissions:'Admissions', staff:'Staff',
  correspondence:'Correspondence', communication:'Communication', calls:'Calls',
  documents:'Documents', letters:'Letters & Certificates', visitors:'Visitors',
  appointments:'Appointments', meetings:'Meetings', requests:'Requests',
  complaints:'Complaints', tasks:'Tasks', workflow:'Approvals', examinations:'Examinations',
  attendance:'Attendance', inventory:'Inventory', assets:'Assets', contacts:'Contacts',
  compliance:'Compliance', archive:'Archive', audit:'System Audit',
  inventoryMovements:'Inventory Movements', reportAudit:'Report Audit', workload:'Office Workload',
  admissionTrend:'Admission Trends', receptionTrend:'Reception Trends'
};

function secReportEsc(value){
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

function secReportDef(id, name, category, source, columns, options){
  return Object.assign({
    id, name, category, source, columns, description:'Live report generated from the current school records.',
    dateField:'', filters:['status'], sortKey:columns[0] ? columns[0].key : '', active:true
  }, options || {});
}

const SECRETARIAL_REPORT_REGISTRY = [
  secReportDef('student-register','Student Register','Student Reports','students',
    [{key:'admissionNo',label:'Admission No.'},{key:'name',label:'Name',left:true},{key:'gender',label:'Gender'},{key:'dob',label:'Date of birth'},{key:'age',label:'Age'},{key:'className',label:'Class'},{key:'section',label:'Section'},{key:'status',label:'Status'}],
    {description:'All enrolled pupils with identity, placement and status information.',filters:['date','class','section','gender','status'],dateField:'enrollmentDate',sortKey:'className'}),
  secReportDef('students-by-class','Student List by Class','Student Reports','students',
    [{key:'className',label:'Class'},{key:'section',label:'Section'},{key:'admissionNo',label:'Admission No.'},{key:'name',label:'Name',left:true},{key:'gender',label:'Gender'},{key:'age',label:'Age'},{key:'status',label:'Status'}],
    {description:'Pupil register grouped by class and section.',filters:['class','section','gender','status'],sortKey:'className'}),
  secReportDef('student-gender','Student Gender Report','Student Reports','students',
    [{key:'gender',label:'Gender'},{key:'className',label:'Class'},{key:'name',label:'Name',left:true},{key:'admissionNo',label:'Admission No.'}],
    {description:'Students arranged by gender and class.',filters:['class','gender','status'],sortKey:'gender'}),
  secReportDef('student-status','Student Status Report','Student Reports','students',
    [{key:'status',label:'Status'},{key:'className',label:'Class'},{key:'name',label:'Name',left:true},{key:'admissionNo',label:'Admission No.'},{key:'enrollmentDate',label:'Enrollment date'}],
    {description:'Current, transferred, withdrawn, graduated and archived student records.',filters:['class','status'],sortKey:'status'}),
  secReportDef('active-students','Active Students','Student Reports','students',
    [{key:'admissionNo',label:'Admission No.'},{key:'name',label:'Name',left:true},{key:'className',label:'Class'},{key:'section',label:'Section'},{key:'parent',label:'Parent / Guardian'},{key:'phone',label:'Contact'}],
    {description:'Students currently active on the school roll.',filters:['class','section','gender'],preset:{status:'Active'},sortKey:'className'}),
  secReportDef('student-parent-guardian','Student Parent / Guardian Report','Student Reports','students',
    [{key:'name',label:'Student',left:true},{key:'admissionNo',label:'Admission No.'},{key:'className',label:'Class'},{key:'parent',label:'Parent / Guardian',left:true},{key:'phone',label:'Phone'},{key:'address',label:'Address',left:true}],
    {description:'Student-to-parent and guardian contact report.',filters:['class','section'],sortKey:'className'}),
  secReportDef('new-admissions','New Admissions','Student Reports','admissions',
    [{key:'applicationDate',label:'Application date'},{key:'applicant',label:'Applicant',left:true},{key:'guardian',label:'Guardian',left:true},{key:'classApplied',label:'Class'},{key:'status',label:'Status'},{key:'admissionNo',label:'Admission No.'}],
    {description:'Admission applications received in the selected period.',filters:['date','class','status'],dateField:'applicationDate',sortKey:'applicationDate'}),

  secReportDef('parent-directory','Parent Directory','Parent & Guardian Reports','parents',
    [{key:'name',label:'Name',left:true},{key:'relationship',label:'Relationship'},{key:'phone',label:'Phone'},{key:'email',label:'Email'},{key:'count',label:'Children'},{key:'children',label:'Linked students',left:true}],
    {description:'Parent and guardian contacts with linked children.',filters:['category'],sortKey:'name'}),
  secReportDef('parents-multiple-children','Parents with Multiple Children','Parent & Guardian Reports','parents',
    [{key:'name',label:'Parent / Guardian',left:true},{key:'phone',label:'Phone'},{key:'count',label:'Children'},{key:'children',label:'Linked students',left:true}],
    {description:'Parents or guardians linked to more than one student.',filters:['category'],predicate:function(row){return Number(row.count)>1;},sortKey:'count'}),
  secReportDef('parent-communication','Parent Communication History','Parent & Guardian Reports','communication',
    [{key:'scheduledDate',label:'Date'},{key:'channel',label:'Channel'},{key:'audience',label:'Audience',left:true},{key:'recipient',label:'Recipient',left:true},{key:'subject',label:'Subject',left:true},{key:'status',label:'Status'}],
    {description:'Recorded communication with parent and guardian audiences.',filters:['date','category','status'],dateField:'scheduledDate',sortKey:'scheduledDate',predicate:function(row){return /parent|guardian/i.test(String(row.audience||'')+' '+String(row.recipient||''));}}),
  secReportDef('parent-appointments','Parent Appointments','Parent & Guardian Reports','appointments',
    [{key:'date',label:'Date'},{key:'time',label:'Time'},{key:'visitor',label:'Parent / requester',left:true},{key:'purpose',label:'Purpose',left:true},{key:'responsible',label:'Responsible'},{key:'status',label:'Status'}],
    {description:'Appointments requested by or held with parents and guardians.',filters:['date','status'],dateField:'date',sortKey:'date',predicate:function(row){return /parent|guardian/i.test(String(row.appointmentType||'')+' '+String(row.visitor||''));}}),

  secReportDef('admission-applications','Admission Applications','Admission Reports','admissions',
    [{key:'applicationDate',label:'Application date'},{key:'applicant',label:'Applicant',left:true},{key:'guardian',label:'Guardian',left:true},{key:'classApplied',label:'Class'},{key:'decision',label:'Decision'},{key:'status',label:'Status'}],
    {description:'Complete admission application register.',filters:['date','class','status'],dateField:'applicationDate',sortKey:'applicationDate'}),
  secReportDef('admissions-by-status','Applications by Status','Admission Reports','admissions',
    [{key:'status',label:'Status'},{key:'applicationDate',label:'Application date'},{key:'applicant',label:'Applicant',left:true},{key:'classApplied',label:'Class'},{key:'decision',label:'Decision'}],
    {description:'Admissions grouped by workflow status.',filters:['date','class','status'],dateField:'applicationDate',sortKey:'status'}),
  secReportDef('approved-admissions','Approved Applications','Admission Reports','admissions',
    [{key:'admissionNo',label:'Admission No.'},{key:'applicant',label:'Applicant',left:true},{key:'guardian',label:'Guardian',left:true},{key:'classApplied',label:'Class'},{key:'applicationDate',label:'Application date'},{key:'status',label:'Status'}],
    {description:'Applications approved for enrollment.',filters:['date','class'],dateField:'applicationDate',preset:{status:'Approved'},sortKey:'classApplied'}),
  secReportDef('admission-interviews','Interview Schedule','Admission Reports','admissions',
    [{key:'interviewDate',label:'Interview date'},{key:'applicant',label:'Applicant',left:true},{key:'guardian',label:'Guardian',left:true},{key:'classApplied',label:'Class'},{key:'interviewNotes',label:'Notes',left:true}],
    {description:'Scheduled admission interviews and notes.',filters:['date','class','status'],dateField:'interviewDate',sortKey:'interviewDate',predicate:function(row){return !!row.interviewDate;}}),
  secReportDef('admission-conversion','Enrollment Conversion Report','Admission Reports','admissions',
    [{key:'applicant',label:'Applicant',left:true},{key:'applicationDate',label:'Application date'},{key:'classApplied',label:'Class'},{key:'decision',label:'Decision'},{key:'status',label:'Status'},{key:'admissionNo',label:'Admission No.'}],
    {description:'Admission applications compared with approved and enrolled outcomes.',filters:['date','class','status'],dateField:'applicationDate',sortKey:'status'}),

  secReportDef('staff-register','Staff Register','Staff Reports','staff',
    [{key:'staffId',label:'Staff ID'},{key:'name',label:'Name',left:true},{key:'staffType',label:'Staff type'},{key:'department',label:'Department'},{key:'position',label:'Position'},{key:'phone',label:'Phone'},{key:'status',label:'Status'}],
    {description:'Teachers and non-teaching staff directory.',filters:['department','status','category'],sortKey:'name'}),
  secReportDef('teachers-list','Teachers List','Staff Reports','staff',
    [{key:'staffId',label:'Staff ID'},{key:'name',label:'Teacher',left:true},{key:'department',label:'Department'},{key:'position',label:'Position'},{key:'phone',label:'Phone'},{key:'email',label:'Email'}],
    {description:'Teaching staff and their contact details.',filters:['department','status'],sortKey:'name',predicate:function(row){return row.staffType==='Teacher';}}),
  secReportDef('staff-by-department','Staff by Department','Staff Reports','staff',
    [{key:'department',label:'Department'},{key:'name',label:'Name',left:true},{key:'staffType',label:'Staff type'},{key:'position',label:'Position'},{key:'status',label:'Status'}],
    {description:'Personnel organized by department.',filters:['department','status','category'],sortKey:'department'}),
  secReportDef('staff-contact-directory','Staff Contact Directory','Staff Reports','staff',
    [{key:'name',label:'Name',left:true},{key:'staffType',label:'Staff type'},{key:'department',label:'Department'},{key:'phone',label:'Phone'},{key:'email',label:'Email'},{key:'emergencyContact',label:'Emergency contact'}],
    {description:'Staff contact list for office use.',filters:['department','status'],sortKey:'name'}),
  secReportDef('expiring-staff-documents','Expiring Staff Documents','Staff Reports','documents',
    [{key:'expiryDate',label:'Expiry date'},{key:'title',label:'Document',left:true},{key:'owner',label:'Staff member',left:true},{key:'category',label:'Category'},{key:'status',label:'Status'}],
    {description:'Staff-related documents due to expire.',filters:['date','category','status'],dateField:'expiryDate',sortKey:'expiryDate',predicate:function(row){return /staff/i.test(String(row.category||'')+' '+String(row.owner||''));}}),

  secReportDef('correspondence-register','Correspondence Register','Correspondence Reports','correspondence',
    [{key:'date',label:'Date'},{key:'direction',label:'Direction'},{key:'reference',label:'Reference'},{key:'sender',label:'Sender',left:true},{key:'recipient',label:'Recipient',left:true},{key:'subject',label:'Subject',left:true},{key:'status',label:'Status'}],
    {description:'Incoming and outgoing correspondence register.',filters:['date','status','category','priority'],dateField:'date',sortKey:'date'}),
  secReportDef('incoming-correspondence','Incoming Correspondence','Correspondence Reports','correspondence',
    [{key:'date',label:'Date received'},{key:'reference',label:'Reference'},{key:'sender',label:'Sender',left:true},{key:'senderOrg',label:'Organization',left:true},{key:'subject',label:'Subject',left:true},{key:'deadline',label:'Deadline'},{key:'status',label:'Status'}],
    {description:'Official correspondence received by the school.',filters:['date','status','category','priority'],dateField:'date',sortKey:'date',preset:{direction:'Incoming'}}),
  secReportDef('outgoing-correspondence','Outgoing Correspondence','Correspondence Reports','correspondence',
    [{key:'date',label:'Date'},{key:'reference',label:'Reference'},{key:'recipient',label:'Recipient',left:true},{key:'subject',label:'Subject',left:true},{key:'assignedTo',label:'Prepared / assigned to'},{key:'status',label:'Status'}],
    {description:'Letters and official correspondence sent by the school.',filters:['date','status','category','priority'],dateField:'date',sortKey:'date',preset:{direction:'Outgoing'}}),
  secReportDef('overdue-correspondence','Overdue Correspondence','Correspondence Reports','correspondence',
    [{key:'deadline',label:'Deadline'},{key:'reference',label:'Reference'},{key:'subject',label:'Subject',left:true},{key:'assignedTo',label:'Assigned to'},{key:'priority',label:'Priority'},{key:'status',label:'Status'}],
    {description:'Correspondence with a past deadline that is not closed.',filters:['date','status','category','priority'],dateField:'deadline',sortKey:'deadline',predicate:function(row){return row.deadline && row.deadline<secReportToday() && !['Completed','Closed'].includes(row.status);}}),

  secReportDef('communication-register','Communication Register','Communication Reports','communication',
    [{key:'scheduledDate',label:'Date'},{key:'channel',label:'Channel'},{key:'audience',label:'Audience',left:true},{key:'recipient',label:'Recipient',left:true},{key:'subject',label:'Subject',left:true},{key:'status',label:'Status'}],
    {description:'Messages, notices and communication history.',filters:['date','status','category'],dateField:'scheduledDate',sortKey:'scheduledDate'}),
  secReportDef('communication-by-channel','Communication by Channel','Communication Reports','communication',
    [{key:'channel',label:'Channel'},{key:'scheduledDate',label:'Date'},{key:'audience',label:'Audience',left:true},{key:'recipient',label:'Recipient',left:true},{key:'deliveryStatus',label:'Delivery status'},{key:'status',label:'Status'}],
    {description:'Communication activity by delivery channel.',filters:['date','status','category'],dateField:'scheduledDate',sortKey:'channel'}),
  secReportDef('scheduled-messages','Scheduled Messages','Communication Reports','communication',
    [{key:'scheduledDate',label:'Scheduled date'},{key:'channel',label:'Channel'},{key:'audience',label:'Audience',left:true},{key:'subject',label:'Subject',left:true},{key:'status',label:'Status'}],
    {description:'Messages planned for future delivery.',filters:['date','status','category'],dateField:'scheduledDate',preset:{status:'Scheduled'},sortKey:'scheduledDate'}),

  secReportDef('call-register','Call Register','Call Reports','calls',
    [{key:'callDate',label:'Date'},{key:'callTime',label:'Time'},{key:'caller',label:'Caller',left:true},{key:'phone',label:'Phone'},{key:'personRequested',label:'Person requested',left:true},{key:'reason',label:'Reason',left:true},{key:'status',label:'Status'}],
    {description:'Telephone calls received and recorded by the office.',filters:['date','status','category'],dateField:'callDate',sortKey:'callDate'}),
  secReportDef('calls-follow-up','Calls Requiring Follow-up','Call Reports','calls',
    [{key:'callDate',label:'Date'},{key:'caller',label:'Caller',left:true},{key:'personRequested',label:'Person requested',left:true},{key:'actionRequired',label:'Action required',left:true},{key:'followUpDate',label:'Follow-up date'},{key:'status',label:'Status'}],
    {description:'Calls with outstanding actions or follow-up dates.',filters:['date','status'],dateField:'followUpDate',sortKey:'followUpDate',predicate:function(row){return row.actionRequired || row.followUpDate || row.status==='Follow-up Required';}}),

  secReportDef('document-register','Document Register','Document Reports','documents',
    [{key:'title',label:'Document',left:true},{key:'category',label:'Category'},{key:'owner',label:'Owner / related person',left:true},{key:'version',label:'Version'},{key:'uploadDate',label:'Upload date'},{key:'expiryDate',label:'Expiry date'},{key:'status',label:'Status'}],
    {description:'Document library with owners, versions and expiry status.',filters:['date','category','status'],dateField:'uploadDate',sortKey:'title'}),
  secReportDef('expiring-documents','Expiring Documents','Document Reports','documents',
    [{key:'expiryDate',label:'Expiry date'},{key:'title',label:'Document',left:true},{key:'category',label:'Category'},{key:'owner',label:'Owner / related person',left:true},{key:'status',label:'Status'}],
    {description:'Documents expiring within the configured reporting period.',filters:['date','category','status'],dateField:'expiryDate',sortKey:'expiryDate',predicate:function(row){return row.expiryDate && row.expiryDate<=secReportDatePlus(30);}}),
  secReportDef('documents-by-category','Documents by Category','Document Reports','documents',
    [{key:'category',label:'Category'},{key:'title',label:'Document',left:true},{key:'owner',label:'Owner / related person',left:true},{key:'uploadDate',label:'Upload date'},{key:'status',label:'Status'}],
    {description:'Documents grouped for filing and review.',filters:['date','category','status'],dateField:'uploadDate',sortKey:'category'}),

  secReportDef('letters-generated','Letters Generated','Letter & Certificate Reports','letters',
    [{key:'issuedDate',label:'Issued date'},{key:'letterType',label:'Type'},{key:'title',label:'Title',left:true},{key:'recipient',label:'Recipient',left:true},{key:'preparedBy',label:'Prepared by'},{key:'status',label:'Status'}],
    {description:'Generated letters and certificates.',filters:['date','category','status'],dateField:'issuedDate',sortKey:'issuedDate'}),
  secReportDef('letters-awaiting-approval','Letters Awaiting Approval','Letter & Certificate Reports','letters',
    [{key:'letterType',label:'Type'},{key:'title',label:'Title',left:true},{key:'recipient',label:'Recipient',left:true},{key:'preparedBy',label:'Prepared by'},{key:'status',label:'Status'}],
    {description:'Letters and certificates waiting for review.',filters:['status','category'],preset:{status:'For Review'},sortKey:'letterType'}),
  secReportDef('certificates-generated','Certificates Generated','Letter & Certificate Reports','letters',
    [{key:'issuedDate',label:'Issued date'},{key:'title',label:'Certificate',left:true},{key:'recipient',label:'Recipient',left:true},{key:'relatedStudent',label:'Student',left:true},{key:'status',label:'Status'}],
    {description:'Certificates created by the office.',filters:['date','status'],dateField:'issuedDate',sortKey:'issuedDate',predicate:function(row){return row.letterType==='Certificate';}}),

  secReportDef('visitor-register','Visitor Register','Visitor Reports','visitors',
    [{key:'visitDate',label:'Date'},{key:'timeIn',label:'Time in'},{key:'timeOut',label:'Time out'},{key:'name',label:'Visitor',left:true},{key:'organization',label:'Organization',left:true},{key:'personVisited',label:'Person visited',left:true},{key:'status',label:'Status'}],
    {description:'Visitor register with verification and visit status.',filters:['date','status','category'],dateField:'visitDate',sortKey:'visitDate'}),
  secReportDef('todays-visitors','Today’s Visitors','Visitor Reports','visitors',
    [{key:'timeIn',label:'Time in'},{key:'name',label:'Visitor',left:true},{key:'organization',label:'Organization',left:true},{key:'personVisited',label:'Person visited',left:true},{key:'status',label:'Status'}],
    {description:'Visitors expected, checked in or recorded today.',filters:['status','category'],preset:{visitDate:secReportToday()},sortKey:'timeIn'}),
  secReportDef('visitors-on-premises','Visitors Currently on Premises','Visitor Reports','visitors',
    [{key:'timeIn',label:'Time in'},{key:'name',label:'Visitor',left:true},{key:'organization',label:'Organization',left:true},{key:'personVisited',label:'Person visited',left:true},{key:'badgeNumber',label:'Badge'},{key:'status',label:'Status'}],
    {description:'Visitors who have not yet checked out.',filters:['status','category'],sortKey:'timeIn',predicate:function(row){return ['Checked In','Waiting','In Progress'].includes(row.status);}}),
  secReportDef('visitor-history','Visitor History','Visitor Reports','visitors',
    [{key:'visitDate',label:'Date'},{key:'name',label:'Visitor',left:true},{key:'organization',label:'Organization',left:true},{key:'reason',label:'Reason',left:true},{key:'personVisited',label:'Person visited',left:true},{key:'status',label:'Status'}],
    {description:'Historical visitor activity for reception review.',filters:['date','status','category'],dateField:'visitDate',sortKey:'visitDate'}),

  secReportDef('appointment-register','Appointment Register','Appointment Reports','appointments',
    [{key:'date',label:'Date'},{key:'time',label:'Time'},{key:'visitor',label:'Visitor / requester',left:true},{key:'appointmentType',label:'Type'},{key:'purpose',label:'Purpose',left:true},{key:'responsible',label:'Responsible'},{key:'status',label:'Status'}],
    {description:'Appointments, purposes, responsible staff and outcomes.',filters:['date','status','category'],dateField:'date',sortKey:'date'}),
  secReportDef('upcoming-appointments','Upcoming Appointments','Appointment Reports','appointments',
    [{key:'date',label:'Date'},{key:'time',label:'Time'},{key:'visitor',label:'Visitor / requester',left:true},{key:'appointmentType',label:'Type'},{key:'responsible',label:'Responsible'},{key:'status',label:'Status'}],
    {description:'Appointments scheduled from today onward.',filters:['date','status','category'],sortKey:'date',predicate:function(row){return row.date>=secReportToday() && row.status!=='Cancelled';}}),
  secReportDef('appointment-types','Appointments by Type','Appointment Reports','appointments',
    [{key:'appointmentType',label:'Type'},{key:'date',label:'Date'},{key:'visitor',label:'Visitor / requester',left:true},{key:'purpose',label:'Purpose',left:true},{key:'status',label:'Status'}],
    {description:'Appointments grouped by visitor or meeting type.',filters:['date','status','category'],dateField:'date',sortKey:'appointmentType'}),

  secReportDef('meeting-register','Meeting Register','Meeting Reports','meetings',
    [{key:'date',label:'Date'},{key:'time',label:'Time'},{key:'title',label:'Meeting',left:true},{key:'meetingType',label:'Type'},{key:'venue',label:'Venue'},{key:'chair',label:'Chair / organizer'},{key:'minutesStatus',label:'Minutes'}],
    {description:'Meetings, agendas, attendance and minutes status.',filters:['date','status','category'],dateField:'date',sortKey:'date'}),
  secReportDef('upcoming-meetings','Upcoming Meetings','Meeting Reports','meetings',
    [{key:'date',label:'Date'},{key:'time',label:'Time'},{key:'title',label:'Meeting',left:true},{key:'meetingType',label:'Type'},{key:'venue',label:'Venue'},{key:'chair',label:'Chair / organizer'}],
    {description:'Meetings scheduled from today onward.',filters:['date','category'],dateField:'date',sortKey:'date',predicate:function(row){return row.date>=secReportToday();}}),
  secReportDef('meeting-actions','Outstanding Meeting Actions','Meeting Reports','meetings',
    [{key:'title',label:'Meeting',left:true},{key:'date',label:'Date'},{key:'actionItems',label:'Action items',left:true},{key:'followUpDate',label:'Follow-up date'},{key:'minutesStatus',label:'Minutes'}],
    {description:'Meeting action items requiring follow-up.',filters:['date','category'],dateField:'followUpDate',sortKey:'followUpDate',predicate:function(row){return !!row.actionItems;}}),

  secReportDef('request-register','Request Register','Request & Complaint Reports','requests',
    [{key:'submittedDate',label:'Submitted'},{key:'requestType',label:'Request type'},{key:'requester',label:'Requester',left:true},{key:'relatedStudent',label:'Student',left:true},{key:'assignedTo',label:'Assigned to'},{key:'dueDate',label:'Due date'},{key:'status',label:'Status'}],
    {description:'Requests, inquiries, transfers and certificate requests.',filters:['date','status','category','priority','assigned'],dateField:'submittedDate',sortKey:'submittedDate'}),
  secReportDef('pending-requests','Pending Requests','Request & Complaint Reports','requests',
    [{key:'submittedDate',label:'Submitted'},{key:'requestType',label:'Request type'},{key:'requester',label:'Requester',left:true},{key:'assignedTo',label:'Assigned to'},{key:'dueDate',label:'Due date'},{key:'priority',label:'Priority'},{key:'status',label:'Status'}],
    {description:'Requests that are not yet completed or closed.',filters:['date','status','category','priority','assigned'],dateField:'submittedDate',sortKey:'dueDate',predicate:function(row){return !['Completed','Closed','Rejected'].includes(row.status);}}),
  secReportDef('complaint-register','Complaint Register','Request & Complaint Reports','complaints',
    [{key:'complainant',label:'Complainant',left:true},{key:'student',label:'Student',left:true},{key:'type',label:'Category'},{key:'responsible',label:'Responsible'},{key:'followUpDate',label:'Follow-up date'},{key:'resolution',label:'Resolution',left:true},{key:'status',label:'Status'}],
    {description:'Complaints and inquiries with responsibility and resolution.',filters:['date','status','category','assigned'],dateField:'followUpDate',sortKey:'followUpDate'}),
  secReportDef('open-complaints','Open Complaints','Request & Complaint Reports','complaints',
    [{key:'complainant',label:'Complainant',left:true},{key:'student',label:'Student',left:true},{key:'type',label:'Category'},{key:'responsible',label:'Responsible'},{key:'followUpDate',label:'Follow-up date'},{key:'status',label:'Status'}],
    {description:'Complaints requiring action or resolution.',filters:['date','status','category','assigned'],dateField:'followUpDate',sortKey:'followUpDate',predicate:function(row){return !['Resolved','Closed'].includes(row.status);}}),

  secReportDef('task-register','Task Register','Task & Workflow Reports','tasks',
    [{key:'task',label:'Task',left:true},{key:'source',label:'Source'},{key:'assignedTo',label:'Assigned to'},{key:'dueDate',label:'Due date'},{key:'priority',label:'Priority'},{key:'status',label:'Status'}],
    {description:'Tasks and follow-ups with due dates and ownership.',filters:['date','status','priority','assigned','source'],dateField:'dueDate',sortKey:'dueDate'}),
  secReportDef('overdue-tasks','Overdue Tasks','Task & Workflow Reports','tasks',
    [{key:'task',label:'Task',left:true},{key:'source',label:'Source'},{key:'assignedTo',label:'Assigned to'},{key:'dueDate',label:'Due date'},{key:'priority',label:'Priority'},{key:'status',label:'Status'}],
    {description:'Tasks past their due date.',filters:['status','priority','assigned','source'],sortKey:'dueDate',predicate:function(row){return row.dueDate && row.dueDate<secReportToday() && !['Completed','Cancelled'].includes(row.status);}}),
  secReportDef('pending-approvals','Pending Approvals','Task & Workflow Reports','workflow',
    [{key:'submittedDate',label:'Submitted'},{key:'workflowType',label:'Workflow'},{key:'item',label:'Item',left:true},{key:'submittedBy',label:'Submitted by'},{key:'reviewer',label:'Reviewer'},{key:'status',label:'Status'}],
    {description:'Approval items waiting for review or decision.',filters:['date','status','category','user'],dateField:'submittedDate',sortKey:'submittedDate',predicate:function(row){return ['Submitted','In Review'].includes(row.status);}}),
  secReportDef('approval-history','Approval History','Task & Workflow Reports','workflow',
    [{key:'submittedDate',label:'Submitted'},{key:'decisionDate',label:'Decision date'},{key:'workflowType',label:'Workflow'},{key:'item',label:'Item',left:true},{key:'approver',label:'Approver'},{key:'status',label:'Status'}],
    {description:'Completed and rejected workflow decisions.',filters:['date','status','category','user'],dateField:'decisionDate',sortKey:'decisionDate'}),

  secReportDef('examination-register','Examination Register','Examination Reports','examinations',
    [{key:'name',label:'Examination',left:true},{key:'date',label:'Date'},{key:'class',label:'Class'},{key:'subject',label:'Subject'},{key:'status',label:'Status'}],
    {description:'Examination schedules and candidate records.',filters:['date','status','class'],dateField:'date',sortKey:'date'}),
  secReportDef('attendance-summary','Attendance Summary','Attendance Reports','attendance',
    [{key:'term',label:'Term'},{key:'className',label:'Class'},{key:'pupils',label:'Pupils'},{key:'daysRecorded',label:'Days recorded'},{key:'present',label:'Present'},{key:'absent',label:'Absent'},{key:'late',label:'Late'},{key:'percentage',label:'Attendance %'}],
    {description:'Attendance totals by class and term.',filters:['class'],sortKey:'className',predicate:function(row){return row.pupils!==undefined;}}),
  secReportDef('absence-register','Absence Register','Attendance Reports','attendance',
    [{key:'term',label:'Term'},{key:'className',label:'Class'},{key:'student',label:'Student',left:true},{key:'admissionNo',label:'Admission No.'},{key:'absent',label:'Absent days'},{key:'late',label:'Late days'}],
    {description:'Student absence and late-arrival summary.',filters:['class'],sortKey:'className',predicate:function(row){return !!row.student;}}),

  secReportDef('inventory-register','Inventory Register','Inventory Reports','inventory',
    [{key:'sku',label:'SKU'},{key:'name',label:'Item',left:true},{key:'category',label:'Category'},{key:'unit',label:'Unit'},{key:'quantity',label:'Quantity'},{key:'reorderLevel',label:'Reorder level'},{key:'status',label:'Status'}],
    {description:'Current stock and reorder information.',filters:['category','status'],sortKey:'name'}),
  secReportDef('low-stock','Low Stock Report','Inventory Reports','inventory',
    [{key:'sku',label:'SKU'},{key:'name',label:'Item',left:true},{key:'category',label:'Category'},{key:'quantity',label:'Quantity'},{key:'reorderLevel',label:'Reorder level'},{key:'status',label:'Status'}],
    {description:'Items at or below their reorder level.',filters:['category','status'],sortKey:'quantity',predicate:function(row){return Number(row.quantity||0)<=Number(row.reorderLevel||0);}}),
  secReportDef('stock-movement','Stock Movement History','Inventory Reports','inventoryMovements',
    [{key:'date',label:'Date'},{key:'sku',label:'SKU'},{key:'item',label:'Item',left:true},{key:'type',label:'Movement'},{key:'quantity',label:'Quantity'},{key:'reference',label:'Reference'}],
    {description:'Stock received, issued and adjusted.',filters:['date','category'],dateField:'date',sortKey:'date'}),

  secReportDef('asset-register','Asset Register','Asset Reports','assets',
    [{key:'assetNo',label:'Asset No.'},{key:'name',label:'Asset',left:true},{key:'category',label:'Category'},{key:'location',label:'Location'},{key:'custodian',label:'Responsible person',left:true},{key:'status',label:'Status'},{key:'cost',label:'Cost'}],
    {description:'Assets, locations, custodians and lifecycle status.',filters:['category','status','assigned'],sortKey:'name'}),
  secReportDef('assets-under-maintenance','Assets under Maintenance','Asset Reports','assets',
    [{key:'assetNo',label:'Asset No.'},{key:'name',label:'Asset',left:true},{key:'category',label:'Category'},{key:'location',label:'Location'},{key:'custodian',label:'Responsible person',left:true},{key:'status',label:'Status'}],
    {description:'Assets currently under maintenance.',filters:['category','status','assigned'],preset:{status:'Under Maintenance'},sortKey:'name'}),
  secReportDef('asset-distribution','Asset Distribution','Asset Reports','assets',
    [{key:'category',label:'Category'},{key:'location',label:'Location'},{key:'assetNo',label:'Asset No.'},{key:'name',label:'Asset',left:true},{key:'status',label:'Status'}],
    {description:'Asset placement and distribution report.',filters:['category','status','assigned'],sortKey:'category'}),

  secReportDef('contact-directory','Contact Directory','Contact Reports','contacts',
    [{key:'name',label:'Name',left:true},{key:'category',label:'Category'},{key:'organization',label:'Organization',left:true},{key:'department',label:'Department'},{key:'relationship',label:'Relationship'},{key:'phone',label:'Phone'},{key:'email',label:'Email'}],
    {description:'Internal and external school contacts.',filters:['category','department'],sortKey:'name'}),
  secReportDef('emergency-contacts','Emergency Contacts','Contact Reports','contacts',
    [{key:'name',label:'Name',left:true},{key:'category',label:'Category'},{key:'organization',label:'Organization',left:true},{key:'phone',label:'Phone'},{key:'email',label:'Email'}],
    {description:'Emergency services and urgent contacts.',filters:['category'],sortKey:'name',predicate:function(row){return /emergency/i.test(String(row.category||''));}}),

  secReportDef('compliance-register','Compliance Register','Compliance Reports','compliance',
    [{key:'record',label:'Record',left:true},{key:'category',label:'Category'},{key:'issuingBody',label:'Issuing body',left:true},{key:'issuedDate',label:'Issued date'},{key:'renewalDate',label:'Renewal date'},{key:'status',label:'Status'}],
    {description:'Registration, licensing, inspection and renewal records.',filters:['date','status','category'],dateField:'renewalDate',sortKey:'renewalDate'}),
  secReportDef('expiring-compliance','Upcoming Renewals','Compliance Reports','compliance',
    [{key:'renewalDate',label:'Renewal date'},{key:'record',label:'Record',left:true},{key:'category',label:'Category'},{key:'issuingBody',label:'Issuing body',left:true},{key:'status',label:'Status'}],
    {description:'Compliance records due for renewal.',filters:['date','status','category'],dateField:'renewalDate',sortKey:'renewalDate',predicate:function(row){return row.renewalDate && row.renewalDate<=secReportDatePlus(90);}}),
  secReportDef('expired-compliance','Expired Compliance Items','Compliance Reports','compliance',
    [{key:'record',label:'Record',left:true},{key:'category',label:'Category'},{key:'issuingBody',label:'Issuing body',left:true},{key:'renewalDate',label:'Renewal date'},{key:'status',label:'Status'}],
    {description:'Expired compliance records requiring attention.',filters:['status','category'],sortKey:'renewalDate',preset:{status:'Expired'}}),

  secReportDef('archive-register','Archive Register','Archive Reports','archive',
    [{key:'archivedDate',label:'Archived date'},{key:'recordType',label:'Record type'},{key:'title',label:'Record',left:true},{key:'retentionUntil',label:'Retention until'},{key:'location',label:'Location'},{key:'status',label:'Status'}],
    {description:'Archived records and retention information.',filters:['date','status','category'],dateField:'archivedDate',sortKey:'archivedDate'}),
  secReportDef('retention-review','Records Due for Retention Review','Archive Reports','archive',
    [{key:'retentionUntil',label:'Retention until'},{key:'recordType',label:'Record type'},{key:'title',label:'Record',left:true},{key:'location',label:'Location'},{key:'status',label:'Status'}],
    {description:'Archived records approaching their retention review date.',filters:['date','status','category'],dateField:'retentionUntil',sortKey:'retentionUntil',predicate:function(row){return row.retentionUntil && row.retentionUntil<=secReportDatePlus(90);}}),

  secReportDef('audit-log','Audit Log Report','System & Audit Reports','audit',
    [{key:'date',label:'Date and time'},{key:'user',label:'User'},{key:'role',label:'Role'},{key:'message',label:'Activity',left:true}],
    {description:'User activity and auditable system actions.',filters:['date','user'],dateField:'date',sortKey:'date'}),
  secReportDef('records-created','Records Created','System & Audit Reports','audit',
    [{key:'date',label:'Date and time'},{key:'user',label:'User'},{key:'role',label:'Role'},{key:'message',label:'Activity',left:true}],
    {description:'Created records and generated actions from the audit trail.',filters:['date','user'],dateField:'date',sortKey:'date',predicate:function(row){return /created|added|enrolled|registered/i.test(row.message);}}),
  secReportDef('report-generation-audit','Report Generation Audit','System & Audit Reports','reportAudit',
    [{key:'date',label:'Date and time'},{key:'user',label:'User'},{key:'report',label:'Report',left:true},{key:'format',label:'Format'},{key:'records',label:'Records'}],
    {description:'Reports generated, printed and exported by users.',filters:['date','user'],dateField:'date',sortKey:'date'}),

  secReportDef('office-workload','Office Workload Overview','Analytical Reports','workload',
    [{key:'register',label:'Register',left:true},{key:'total',label:'Total'},{key:'open',label:'Open'},{key:'completed',label:'Completed'},{key:'archived',label:'Archived'}],
    {description:'Comparative open workload across Secretarial Office registers.',filters:[],sortKey:'open'}),
  secReportDef('admission-trends','Admission Trends','Analytical Reports','admissionTrend',
    [{key:'period',label:'Period'},{key:'applications',label:'Applications'},{key:'approved',label:'Approved'},{key:'rejected',label:'Rejected'},{key:'enrolled',label:'Enrolled'}],
    {description:'Admission volume and conversion by month.',filters:['date'],sortKey:'period'}),
  secReportDef('reception-trends','Reception Activity Trends','Analytical Reports','receptionTrend',
    [{key:'period',label:'Period'},{key:'visitors',label:'Visitors'},{key:'appointments',label:'Appointments'},{key:'calls',label:'Calls'},{key:'meetings',label:'Meetings'}],
    {description:'Visitor, appointment, call and meeting activity over time.',filters:['date'],sortKey:'period'})
];

function secReportToday(){
  return new Date().toISOString().slice(0,10);
}
function secReportDatePlus(days){
  const date = new Date();
  date.setDate(date.getDate()+days);
  return date.toISOString().slice(0,10);
}
function secReportDateInRange(value, from, to){
  if(!value) return !from && !to;
  const date = String(value).slice(0,10);
  return (!from || date>=from) && (!to || date<=to);
}
function secReportFormatGender(value){
  return value==='M' ? 'Male' : value==='F' ? 'Female' : value || '—';
}

async function secReportsLoadData(){
  const students = [];
  for(const term of (App.terms||[])){
    for(const ck of (typeof ALL_CLASS_ORDER!=='undefined' ? ALL_CLASS_ORDER : CLASS_ORDER)){
      if(typeof MOCK_ORDER!=='undefined' && MOCK_ORDER.includes(ck)) continue;
      const records = await loadClassData(term.id, ck);
      records.forEach(student=>students.push({
        id:student.id, term:term.name, termId:term.id, admissionNo:student.admNo||'', name:student.name||'',
        gender:secReportFormatGender(student.gender), dob:formatSchoolDate(student.dob), age:ageFromDob(student.dob) ?? '—', classKey:ck,
        className:(typeof CLASS_LABEL!=='undefined' && CLASS_LABEL[ck]) ? CLASS_LABEL[ck].replace(/&mdash;/g,'-') : ck,
        section:student.section||'', status:student.status||'Active', enrollmentDate:student.joinedDate||'',
        parent:student.guardianName||'', phone:student.guardianPhone||'', address:student.guardianAddress||''
      }));
    }
  }
  const parentsObject = await DB.get('parentsRegistry', {});
  const parents = Object.values(parentsObject||{}).map(parent=>Object.assign({
    name:'', phone:'', email:'', relationship:'', address:'', linkedPupils:[]
  }, parent, {
    count:(parent.linkedPupils||[]).length,
    children:(parent.linkedPupils||[]).map(child=>child.pupilName || child.name || '').filter(Boolean).join('; ')
  }));
  const workspace = async key=> await DB.get(SECRETARIAL_WORKSPACES[key].storageKey, []);
  const admissions = await workspace('admissions');
  const teacherRecords = await DB.get('teachers', []);
  const officeStaff = await workspace('staff');
  const staff = teacherRecords.map(record=>({staffId:record.teacherId||'',name:record.name||'',staffType:'Teacher',department:record.department||'',position:record.position||'',phone:record.phone||'',email:record.email||'',startDate:record.startDate||'',qualifications:record.qualifications||'',emergencyContact:record.emergencyContact||'',status:record.status||'Active'})).concat(officeStaff.map(record=>({staffId:record.staffId||'',name:record.fullName||'',staffType:record.staffType||'Non-teaching staff',department:record.department||'',position:record.position||'',phone:record.phone||'',email:record.email||'',startDate:record.startDate||'',qualifications:record.qualifications||'',emergencyContact:record.emergencyContact||'',status:record.employmentStatus||'Active'})));
  const logs = await DB.get('logs', []);
  return {
    students, parents, admissions, staff,
    correspondence:await workspace('correspondence'),
    communication:await workspace('communication'),
    calls:await workspace('calls'),
    documents:await workspace('documents'),
    letters:await workspace('letters'),
    visitors:await workspace('visitors'),
    appointments:await workspace('appointments'),
    meetings:await workspace('meetings'),
    requests:await workspace('requests'),
    complaints:await workspace('complaints'),
    tasks:await workspace('tasks'),
    workflow:await workspace('workflow'),
    calendar:await workspace('calendar'),
    examinations:await DB.get('examinations', []),
    attendance:await secReportsAttendanceRows(students),
    inventory:await DB.get('inventory:items', []),
    inventoryMovements:await DB.get('inventory:movements', []),
    assets:await DB.get('assets:register', []),
    contacts:await workspace('contacts'),
    compliance:await workspace('compliance'),
    archive:await workspace('archive'),
    audit:logs.map(log=>({date:log.ts||'',user:log.user||'',role:log.role||'',message:log.msg||''})),
    reportAudit:await DB.get('secretarial:reportAudit', [])
  };
}

async function secReportsAttendanceRows(students){
  const rows = [];
  const terms = App.terms||[];
  for(const term of terms){
    const termStudents = students.filter(student=>student.termId===term.id);
    const classes = [...new Set(termStudents.map(student=>student.classKey))];
    for(const ck of classes){
      const classStudents = termStudents.filter(student=>student.classKey===ck);
      const records = await DB.get('attendance:'+term.id+':'+ck, {});
      const dates = Object.keys(records||{});
      let present=0, absent=0, late=0;
      dates.forEach(date=>{
        const day = records[date]||{};
        classStudents.forEach((student,index)=>{
          const value = day[index] || 'present';
          if(value==='present') present++; else if(value==='absent') absent++; else if(value==='late') late++;
        });
      });
      const total = present+absent+late;
      rows.push({term:term.name,termId:term.id,classKey:ck,className:classStudents[0] ? classStudents[0].className : ck,pupils:classStudents.length,daysRecorded:dates.length,present,absent,late,percentage:total ? Math.round(present/total*1000)/10 : 0});
      classStudents.forEach((student,index)=>{
        let studentAbsent=0, studentLate=0;
        dates.forEach(date=>{ const value=(records[date]||{})[index]; if(value==='absent') studentAbsent++; if(value==='late') studentLate++; });
        rows.push({term:term.name,termId:term.id,classKey:ck,className:student.className,student:student.name,admissionNo:student.admissionNo,absent:studentAbsent,late:studentLate});
      });
    }
  }
  return rows;
}

function secReportUserKey(){
  return (App.session && (App.session.uid || App.session.name || App.session.email)) || 'default';
}

async function secReportPreferences(){
  const all = await DB.get('secretarial:reportPreferences', {});
  const key = secReportUserKey();
  const prefs = Object.assign({favorites:{},recent:[],generatedToday:{date:'',count:0}}, all[key] || {});
  prefs.favorites = prefs.favorites || {};
  prefs.recent = Array.isArray(prefs.recent) ? prefs.recent : [];
  prefs.generatedToday = prefs.generatedToday || {date:'',count:0};
  return prefs;
}

async function secReportSavePreferences(prefs){
  const all = await DB.get('secretarial:reportPreferences', {});
  all[secReportUserKey()] = prefs;
  await DB.set('secretarial:reportPreferences', all);
}

async function secReportRegistryWithCustom(){
  const custom = await DB.get('secretarial:customReports', []);
  const customDefs = (Array.isArray(custom) ? custom : []).map(item=>secReportDef(
    item.id, item.name, item.category || 'Analytical Reports', item.source,
    item.columns || [], {description:item.description || 'Custom report built from school records.', filters:item.filters || [], custom:true, createdBy:item.createdBy}
  ));
  return SECRETARIAL_REPORT_REGISTRY.filter(def=>def.active!==false).concat(customDefs);
}

function secReportInventoryQuantity(item, movements){
  const itemId = item.id;
  return (Array.isArray(movements) ? movements : []).filter(move=>move.itemId===itemId).reduce((total, move)=>{
    const qty = Number(move.qty !== undefined ? move.qty : move.quantity) || 0;
    if(move.type==='Receipt') return total + qty;
    if(move.type==='Issue') return total - qty;
    if(move.type==='Transfer') return total + (move.targetWarehouseId ? 0 : -qty);
    if(move.type==='Adjustment') return total + (move.adjustmentDirection==='Decrease' ? -qty : qty);
    return total;
  }, Number(item.quantity !== undefined ? item.quantity : item.qty) || 0);
}

function secReportSourceRows(def, data){
  if(def.source==='workload'){
    return Object.entries(SECRETARIAL_WORKSPACES).filter(([key])=>key!=='schoolProfile').map(([key, workspace])=>{
      const rows = data[key] || [];
      const active = rows.filter(row=>!row.archived);
      const closed = rows.filter(row=>['Completed','Closed','Approved','Sent','Archived','Cancelled','Checked Out'].includes(row.status));
      return {register:workspace.singular,total:rows.length,open:Math.max(0,active.length-closed.length),completed:closed.length,archived:rows.filter(row=>row.archived).length};
    });
  }
  if(def.source==='admissionTrend'){
    const buckets = {};
    (data.admissions || []).forEach(row=>{
      const period = String(row.applicationDate || '').slice(0,7) || 'Undated';
      buckets[period] = buckets[period] || {period,applications:0,approved:0,rejected:0,enrolled:0};
      buckets[period].applications++;
      if(row.status==='Approved' || row.decision==='Approved') buckets[period].approved++;
      if(row.status==='Rejected' || row.decision==='Rejected') buckets[period].rejected++;
      if(row.status==='Enrolled') buckets[period].enrolled++;
    });
    return Object.values(buckets).sort((a,b)=>String(a.period).localeCompare(String(b.period)));
  }
  if(def.source==='receptionTrend'){
    const buckets = {};
    [['visitors','visitors'],['appointments','appointments'],['calls','calls'],['meetings','meetings']].forEach(pair=>{
      (data[pair[0]] || []).forEach(row=>{
        const date = row.visitDate || row.date || row.callDate || '';
        const period = String(date).slice(0,7) || 'Undated';
        buckets[period] = buckets[period] || {period,visitors:0,appointments:0,calls:0,meetings:0};
        buckets[period][pair[1]]++;
      });
    });
    return Object.values(buckets).sort((a,b)=>String(a.period).localeCompare(String(b.period)));
  }
  if(def.source==='inventory'){
    return (data.inventory || []).map(item=>Object.assign({},item,{
      quantity:secReportInventoryQuantity(item,data.inventoryMovements),
      status:item.status || (item.active===false ? 'Inactive' : 'Active')
    }));
  }
  if(def.source==='inventoryMovements'){
    const items = data.inventory || [];
    return (data.inventoryMovements || []).map(move=>{
      const item = items.find(entry=>entry.id===move.itemId) || {};
      return Object.assign({},move,{sku:item.sku || '',item:item.name || '',quantity:move.qty !== undefined ? move.qty : move.quantity,reference:move.ref || move.reference || ''});
    });
  }
  if(def.source==='examinations'){
    return (data.examinations || []).map(row=>Object.assign({},row,{class:row.class || row.classKey || '',status:row.status || 'Scheduled'}));
  }
  if(def.source==='assets'){
    return (data.assets || []).map(row=>Object.assign({},row,{cost:Number(row.cost)||0}));
  }
  if(def.source==='reportAudit'){
    return (data.reportAudit || []).map(row=>Object.assign({},row,{date:row.date || row.generatedAt || '',user:row.user || row.generatedBy || '',records:row.records || row.recordCount || 0}));
  }
  return data[def.source] || [];
}

function secReportMatchesFilter(row, def, filters){
  const dateValue = def.dateField ? row[def.dateField] : (row.date || row.applicationDate || row.visitDate || row.callDate || '');
  if((filters.from || filters.to) && !secReportDateInRange(dateValue,filters.from,filters.to)) return false;
  if(filters.status && String(row.status || '')!==String(filters.status)) return false;
  if(filters.className && String(row.className || row.class || row.classApplied || '')!==String(filters.className)) return false;
  if(filters.section && String(row.section || '')!==String(filters.section)) return false;
  if(filters.gender && String(row.gender || '')!==String(filters.gender)) return false;
  if(filters.department && String(row.department || '')!==String(filters.department)) return false;
  if(filters.category && String(row.category || '')!==String(filters.category)) return false;
  if(filters.priority && String(row.priority || '')!==String(filters.priority)) return false;
  if(filters.assigned && String(row.assignedTo || row.custodian || row.responsible || '')!==String(filters.assigned)) return false;
  if(filters.source && String(row.source || row.channel || '')!==String(filters.source)) return false;
  if(filters.user && String(row.user || row.createdBy || row.uploadedBy || '')!==String(filters.user)) return false;
  return true;
}

function secReportRows(def,data,filters){
  let rows = secReportSourceRows(def,data).filter(row=>!def.predicate || def.predicate(row));
  if(def.preset) rows = rows.filter(row=>Object.keys(def.preset).every(key=>String(row[key] || '')===String(def.preset[key])));
  rows = rows.filter(row=>secReportMatchesFilter(row,def,filters || {}));
  const sortKey = def.sortKey || (def.columns[0] && def.columns[0].key);
  return rows.sort((a,b)=>String(a[sortKey] === undefined ? '' : a[sortKey]).localeCompare(String(b[sortKey] === undefined ? '' : b[sortKey]),undefined,{numeric:true,sensitivity:'base'}));
}

function secReportDisplayValue(value, key){
  if(value === undefined || value === null || value === '') return '—';
  if(key === 'enrollmentDate') return formatSchoolDate(value);
  if(Array.isArray(value)) return value.join(', ');
  if(typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function secReportValues(rows,key){
  return [...new Set(rows.map(row=>row[key]).filter(value=>value!==undefined && value!==null && value!=='' && typeof value!=='object').map(String))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
}

function secReportFilterLabel(key){
  return {class:'Class',section:'Section',gender:'Gender',department:'Department',category:'Category',priority:'Priority',assigned:'Assigned to',source:'Source / channel',user:'User',status:'Status'}[key] || key;
}

function secReportFilterMarkup(def, rows, filters){
  const filterKeys = def.filters || [];
  let html = '';
  if(filterKeys.includes('date')){
    html += '<label class="field"><span>From</span><input type="date" id="secReportFrom" value="'+secReportEsc(filters.from || '')+'"></label>';
    html += '<label class="field"><span>To</span><input type="date" id="secReportTo" value="'+secReportEsc(filters.to || '')+'"></label>';
  }
  filterKeys.filter(key=>key!=='date').forEach(key=>{
    let values = [];
    if(key==='class') values = secReportValues(rows,'className').concat(secReportValues(rows,'class')).filter((value,index,array)=>array.indexOf(value)===index);
    else if(key==='assigned') values = secReportValues(rows,'assignedTo').concat(secReportValues(rows,'custodian')).concat(secReportValues(rows,'responsible')).filter((value,index,array)=>array.indexOf(value)===index);
    else if(key==='source') values = secReportValues(rows,'source').concat(secReportValues(rows,'channel')).filter((value,index,array)=>array.indexOf(value)===index);
    else if(key==='user') values = secReportValues(rows,'user').concat(secReportValues(rows,'createdBy')).filter((value,index,array)=>array.indexOf(value)===index);
    else values = secReportValues(rows,key);
    html += '<label class="field"><span>'+secReportEsc(secReportFilterLabel(key))+'</span><select data-sec-report-filter="'+secReportEsc(key)+'"><option value="">All</option>'+values.map(value=>'<option value="'+secReportEsc(value)+'" '+(String(filters[key] || '')===String(value)?'selected':'')+'>'+secReportEsc(value)+'</option>').join('')+'</select></label>';
  });
  return html;
}

function secReportFilterObject(def){
  const state = App.secretarialReportViewState && App.secretarialReportViewState[def.id];
  return Object.assign({}, state && state.filters || {});
}

function secReportFiltersSummary(def, filters){
  const values = [];
  if(filters.from || filters.to) values.push((filters.from || 'Beginning')+' to '+(filters.to || 'Today'));
  Object.keys(filters).filter(key=>key!=='from' && key!=='to' && filters[key]).forEach(key=>values.push(secReportFilterLabel(key)+': '+filters[key]));
  return values.length ? values.join(' | ') : 'All records';
}

function secReportPrintHtml(def, rows, filters){
  const school = SETTINGS.schoolName || 'School';
  const headers = def.columns.map(column=>'<th class="'+(column.left?'left':'')+'">'+secReportEsc(column.label)+'</th>').join('');
  const body = rows.map(row=>'<tr>'+def.columns.map(column=>'<td class="'+(column.left?'left':'')+'">'+secReportEsc(secReportDisplayValue(row[column.key],column.key))+'</td>').join('')+'</tr>').join('');
  return '<div class="sec-report-print-header"><h1>'+secReportEsc(school)+'</h1><div>'+secReportEsc(SETTINGS.physicalAddress || SETTINGS.address || '')+'</div><div>'+secReportEsc([SETTINGS.phone,SETTINGS.email].filter(Boolean).join(' | '))+'</div></div><h2>'+secReportEsc(def.name)+'</h2><div class="meta">Generated '+secReportEsc(secReportToday())+' by '+secReportEsc((App.session && App.session.name) || 'System')+' | '+secReportEsc(secReportFiltersSummary(def,filters))+'</div><table><thead><tr>'+headers+'</tr></thead><tbody>'+body+'</tbody></table><div class="sec-report-print-footer">'+secReportEsc(school)+' | '+secReportEsc(def.name)+'</div>';
}

async function secReportMarkUsed(def, format, recordCount, filters){
  const prefs = await secReportPreferences();
  const today = secReportToday();
  const recent = Array.isArray(prefs.recent) ? prefs.recent.filter(item=>item.id!==def.id) : [];
  recent.unshift({id:def.id,usedAt:new Date().toISOString(),format,records:recordCount});
  prefs.recent = recent.slice(0,8);
  prefs.generatedToday = prefs.generatedToday && prefs.generatedToday.date===today ? prefs.generatedToday : {date:today,count:0};
  prefs.generatedToday.count++;
  await secReportSavePreferences(prefs);
  const audit = await DB.get('secretarial:reportAudit', []);
  audit.unshift({id:'report_'+Date.now().toString(36),reportId:def.id,report:def.name,format,records:recordCount,filters:filters || {},date:new Date().toISOString(),user:(App.session && App.session.name) || 'System'});
  await DB.set('secretarial:reportAudit', audit.slice(0,500));
  if(typeof logAction==='function') await logAction('Generated report '+def.name+' ('+format+')');
}

async function secReportToggleFavorite(id){
  const prefs = await secReportPreferences();
  prefs.favorites = prefs.favorites || {};
  prefs.favorites[id] = !prefs.favorites[id];
  await secReportSavePreferences(prefs);
  renderSecretarialReportsCenter();
}

function secReportAuthorizedBuilder(){
  const role = String((App.session && (App.session.role || App.session.userRole)) || '');
  return ['Developer','Super Administrator','Administrator','Head Teacher','Head Secretary'].includes(role);
}

function secReportFieldOptions(source, sampleRows){
  const workspace = SECRETARIAL_WORKSPACES[source] || Object.values(SECRETARIAL_WORKSPACES).find(item=>item.storageKey===source);
  if(workspace) return workspace.fields.map(field=>({key:field.key,label:field.label}));
  const row = (sampleRows || [])[0] || {};
  let keys = Object.keys(row).filter(key=>!['id','termId','classKey'].includes(key));
  if(!keys.length){
    const registered = SECRETARIAL_REPORT_REGISTRY.find(def=>def.source===source);
    if(registered) return registered.columns.map(column=>({key:column.key,label:column.label}));
  }
  return keys.map(key=>({key,label:key.replace(/([A-Z])/g,' $1').replace(/^./,char=>char.toUpperCase())}));
}

async function openSecretarialReportBuilder(){
  if(!secReportAuthorizedBuilder()){ alert('You do not have permission to build custom reports.'); return; }
  const data = await secReportsLoadData();
  const sourceOptions = Object.entries(SECRETARIAL_REPORT_SOURCE_LABELS).concat([['inventoryMovements','Inventory Movements'],['reportAudit','Report Audit'],['workload','Office Workload'],['admissionTrend','Admission Trends'],['receptionTrend','Reception Trends']]);
  const modal = document.getElementById('modalCard');
  modal.className = 'modal wide';
  modal.innerHTML = '<div class="modal-head"><div><h3>Custom Report Builder</h3><div class="sub">Choose a live source and the columns to include.</div></div><button class="modal-close" id="secBuilderClose">&times;</button></div><div class="modal-body"><div class="field-grid"><label class="field"><span>Report name</span><input id="secBuilderName" placeholder="e.g. Pending parent requests"></label><label class="field"><span>Category</span><select id="secBuilderCategory">'+SECRETARIAL_REPORT_CATEGORIES.map(category=>'<option>'+secReportEsc(category)+'</option>').join('')+'</select></label><label class="field"><span>Data source</span><select id="secBuilderSource">'+sourceOptions.map(pair=>'<option value="'+secReportEsc(pair[0])+'">'+secReportEsc(pair[1])+'</option>').join('')+'</select></label></div><label class="field"><span>Description</span><textarea id="secBuilderDescription" rows="2" placeholder="What this report is used for"></textarea></label><div class="sec-builder-columns" id="secBuilderColumns"></div><div class="modal-actions"><button class="btn line sm" id="secBuilderCancel">Cancel</button><button class="btn sm" id="secBuilderSave">Save report</button></div></div>';
  document.getElementById('modalBackdrop').classList.add('open');
  const sourceControl = document.getElementById('secBuilderSource');
  const drawFields = ()=>{
    const source = sourceControl.value;
    const rows = source==='workload' ? secReportSourceRows({source},data) : (data[source] || []);
    const fields = secReportFieldOptions(source,rows);
    document.getElementById('secBuilderColumns').innerHTML = '<div class="sec-builder-columns-head">Columns</div><div class="sec-builder-columns-grid">'+fields.map((field,index)=>'<label><input type="checkbox" data-sec-builder-field="'+secReportEsc(field.key)+'" '+(index<6?'checked':'')+'><span>'+secReportEsc(field.label)+'</span></label>').join('')+'</div>';
  };
  sourceControl.onchange = drawFields;
  drawFields();
  document.getElementById('secBuilderClose').onclick = closeModal;
  document.getElementById('secBuilderCancel').onclick = closeModal;
  document.getElementById('secBuilderSave').onclick = async ()=>{
    const name = document.getElementById('secBuilderName').value.trim();
    const fields = [...document.querySelectorAll('[data-sec-builder-field]:checked')];
    if(!name || !fields.length){ alert('Enter a report name and select at least one column.'); return; }
    const source = sourceControl.value;
    const rows = source==='workload' ? secReportSourceRows({source},data) : (data[source] || []);
    const fieldMap = Object.fromEntries(secReportFieldOptions(source,rows).map(field=>[field.key,field]));
    const custom = await DB.get('secretarial:customReports', []);
    custom.unshift({id:'custom_'+Date.now().toString(36),name,category:document.getElementById('secBuilderCategory').value,source,columns:fields.map(field=>({key:field.dataset.secBuilderField,label:(fieldMap[field.dataset.secBuilderField] || {}).label || field.dataset.secBuilderField,left:true})),description:document.getElementById('secBuilderDescription').value.trim(),createdBy:(App.session && App.session.name) || 'System',createdAt:new Date().toISOString()});
    await DB.set('secretarial:customReports',custom);
    if(typeof logAction==='function') await logAction('Created custom report '+name);
    closeModal();
    renderSecretarialReportsCenter();
  };
}

async function openSecretarialReportScheduleBuilder(){
  if(!secReportAuthorizedBuilder()){ alert('You do not have permission to manage report schedules.'); return; }
  const registry = await secReportRegistryWithCustom();
  const modal = document.getElementById('modalCard');
  modal.className = 'modal';
  modal.innerHTML = '<div class="modal-head"><div><h3>Report schedule</h3><div class="sub">Save a recurring delivery configuration for a report.</div></div><button class="modal-close" id="secScheduleClose">&times;</button></div><div class="modal-body"><div class="field-grid"><label class="field"><span>Report</span><select id="secScheduleReport">'+registry.map(def=>'<option value="'+secReportEsc(def.id)+'">'+secReportEsc(def.name)+'</option>').join('')+'</select></label><label class="field"><span>Frequency</span><select id="secScheduleFrequency"><option>Daily</option><option>Weekly</option><option>Monthly</option></select></label><label class="field"><span>Format</span><select id="secScheduleFormat"><option>Excel</option><option>CSV</option><option>PDF</option></select></label><label class="field"><span>Next run</span><input id="secScheduleNextRun" type="date" value="'+secReportToday()+'"></label><label class="field sec-field-wide"><span>Delivery destination</span><input id="secScheduleDestination" placeholder="Email, folder or approved delivery destination"></label></div><div class="sec-storage-note">The saved schedule is visible to authorised administrators. An installed server scheduler or Cloud Function can execute the stored schedule.</div><div class="modal-actions"><button class="btn line sm" id="secScheduleCancel">Cancel</button><button class="btn sm" id="secScheduleSave">Save schedule</button></div></div>';
  document.getElementById('modalBackdrop').classList.add('open');
  document.getElementById('secScheduleClose').onclick = closeModal;
  document.getElementById('secScheduleCancel').onclick = closeModal;
  document.getElementById('secScheduleSave').onclick = async ()=>{
    const reportId = document.getElementById('secScheduleReport').value;
    const report = registry.find(def=>def.id===reportId);
    const schedules = await DB.get('secretarial:reportSchedules',[]);
    schedules.unshift({id:'schedule_'+Date.now().toString(36),reportId,report:report ? report.name : reportId,frequency:document.getElementById('secScheduleFrequency').value,format:document.getElementById('secScheduleFormat').value,nextRun:document.getElementById('secScheduleNextRun').value,destination:document.getElementById('secScheduleDestination').value.trim(),active:true,createdBy:(App.session && App.session.name) || 'System',createdAt:new Date().toISOString()});
    await DB.set('secretarial:reportSchedules',schedules);
    if(typeof logAction==='function') await logAction('Created report schedule for '+(report ? report.name : reportId));
    closeModal();
    renderSecretarialReportsCenter();
  };
}

function secReportTone(category){
  return {
    'Student Reports':'students','Parent & Guardian Reports':'guardians','Admission Reports':'admissions',
    'Staff Reports':'staff','Correspondence Reports':'correspondence','Communication Reports':'communication',
    'Call Reports':'calls','Document Reports':'documents','Letter & Certificate Reports':'letters',
    'Visitor Reports':'visitors','Appointment Reports':'appointments','Meeting Reports':'meetings',
    'Request & Complaint Reports':'requests','Task & Workflow Reports':'workflow','Examination Reports':'examinations',
    'Attendance Reports':'attendance','Inventory Reports':'inventory','Asset Reports':'assets',
    'Contact Reports':'contacts','Compliance Reports':'compliance','Archive Reports':'archive',
    'System & Audit Reports':'audit','Analytical Reports':'analytics'
  }[category] || 'default';
}

function secReportWireQuickDock(){
  const dock=document.querySelector('.sec-report-quick-links');
  const override=document.querySelector('[data-sec-report-quick-dock-toggle]');
  if(!dock || !override) return;
  if(App.secretarialQuickDockTimer) clearTimeout(App.secretarialQuickDockTimer);
  const scheduleHide=()=>{
    if(App.secretarialQuickLinksLocked) return;
    if(App.secretarialQuickDockTimer) clearTimeout(App.secretarialQuickDockTimer);
    App.secretarialQuickDockTimer=setTimeout(()=>{
      if(!App.secretarialQuickLinksLocked && !dock.matches(':hover') && !dock.contains(document.activeElement)) dock.classList.add('is-auto-hidden');
    },7000);
  };
  const reveal=()=>{
    dock.classList.remove('is-auto-hidden');
    scheduleHide();
  };
  const syncOverride=()=>{
    const locked=!!App.secretarialQuickLinksLocked;
    override.classList.toggle('active',App.page==='secretarial');
    override.classList.toggle('locked',locked);
    override.setAttribute('aria-pressed',locked?'true':'false');
    override.setAttribute('aria-label',locked?'Release dock and resume auto-hide':'Keep dock visible');
  };
  override.onclick=event=>{
    event.stopPropagation();
    App.secretarialQuickLinksLocked=!App.secretarialQuickLinksLocked;
    if(App.secretarialQuickLinksLocked){
      App.secretarialQuickLinksCollapsed=false;
      dock.classList.remove('is-collapsed','is-auto-hidden');
      dock.classList.add('is-locked');
      if(App.secretarialQuickDockTimer) clearTimeout(App.secretarialQuickDockTimer);
    }else{
      dock.classList.remove('is-locked','is-auto-hidden');
      scheduleHide();
    }
    syncOverride();
  };
  ['mouseenter','mousemove','focusin','pointerdown','touchstart'].forEach(eventName=>dock.addEventListener(eventName,reveal,{passive:true}));
  dock.addEventListener('mouseleave',scheduleHide);
  syncOverride();
  if(!App.secretarialQuickLinksLocked) scheduleHide();
}

async function renderSecretarialReportsCenter(){
  const main = document.getElementById('mainArea');
  const registry = await secReportRegistryWithCustom();
  const prefs = await secReportPreferences();
  const state = App.secretarialReportCenterState = App.secretarialReportCenterState || {search:'',category:'',favoritesOnly:false};
  const query = String(state.search || '').toLowerCase();
  const visible = registry.filter(def=>{
    if(state.category && def.category!==state.category) return false;
    if(state.favoritesOnly && !prefs.favorites[def.id]) return false;
    return !query || (def.name+' '+def.description+' '+def.category).toLowerCase().includes(query);
  });
  const favorites = registry.filter(def=>prefs.favorites[def.id]).slice(0,8);
  const schedules = await DB.get('secretarial:reportSchedules', []);
  const generatedToday = prefs.generatedToday && prefs.generatedToday.date===secReportToday() ? prefs.generatedToday.count : 0;
  const groups = SECRETARIAL_REPORT_CATEGORIES.map(category=>({category,reports:visible.filter(def=>def.category===category)})).filter(group=>group.reports.length);
  const statCard = (tone,icon,label,value,note)=>'<div class="stat-card sec-report-stat-card sec-report-stat-'+tone+'"><div class="sec-report-stat-top"><span class="sec-report-stat-icon">'+icon+'</span><span class="label">'+secReportEsc(label)+'</span></div><div class="value">'+secReportEsc(value)+'</div><div class="sec-report-stat-note"><span>&mdash;</span>'+secReportEsc(note)+'</div></div>';
  const statCards = '<div class="stat-grid sec-report-stat-grid">'+statCard('violet','&#128101;','Available reports',registry.length,'Across office registers')+statCard('mint','&#9733;','Favorites',Object.keys(prefs.favorites || {}).filter(key=>prefs.favorites[key]).length,'Saved for quick access')+statCard('blue','&#128196;','Recently used',(prefs.recent || []).length,'Last 8 report views')+statCard('amber','&#9650;', 'Generated today',generatedToday,'Export and print activity')+statCard('rose','&#9881;','Schedules',Array.isArray(schedules) ? schedules.filter(item=>item.active!==false).length : 0,'Active configurations')+'</div>';
  const quickLinkIcons = ['&#128101;','&#128196;','&#128202;','&#128188;','&#128218;','&#9685;','&#9881;'];
  const quickLinks = SECRETARIAL_REPORT_CATEGORIES.map((category,index)=>({key:category,icon:quickLinkIcons[index%quickLinkIcons.length],label:category.replace(/\s+Reports$/,'')}));
const quickLinksMarkup = '<div class="sec-report-quick-dock"><aside class="sec-report-quick-links '+(App.secretarialQuickLinksCollapsed?'is-collapsed ':'')+(App.secretarialQuickLinksLocked?'is-locked':'')+'"><div class="sec-report-quick-links-head"><span class="sec-report-quick-links-icon">&#9783;</span><strong>Report categories</strong><button class="sec-report-quick-toggle" data-sec-report-quick-toggle title="'+(App.secretarialQuickLinksCollapsed?'Show categories':'Hide categories')+'">'+(App.secretarialQuickLinksCollapsed?'&#43;':'&#8722;')+'</button></div><div class="sec-report-quick-links-list">'+quickLinks.map((link,index)=>'<button class="sec-report-quick-link sec-report-quick-category-'+((index%7)+1)+'" data-sec-report-quick-link="'+secReportEsc(link.key)+'"><span class="sec-report-quick-icon">'+link.icon+'</span><span>'+secReportEsc(link.label)+'</span></button>').join('')+'</div><div class="sec-report-quick-note"><span>&#128161;</span><span>Jump to a Secretarial report category.</span></div></aside></div>';
  const card = (def,index)=>{ const tone=secReportTone(def.category); const variant=(index%8)+1; return '<article class="sec-report-card sec-report-tone-'+tone+' sec-report-card-variant-'+variant+'"><div class="sec-report-card-top"><span class="sec-report-category">'+secReportEsc(def.category)+'</span><button class="sec-icon-button '+(prefs.favorites[def.id]?'active':'')+'" title="'+(prefs.favorites[def.id]?'Remove favorite':'Add favorite')+'" data-sec-report-favorite="'+secReportEsc(def.id)+'">&#9733;</button></div><h3>'+secReportEsc(def.name)+'</h3><p>'+secReportEsc(def.description)+'</p><div class="sec-report-card-foot"><span>'+secReportEsc(SECRETARIAL_REPORT_SOURCE_LABELS[def.source] || def.source)+'</span><button class="btn line sm" data-sec-report-open="'+secReportEsc(def.id)+'">Generate</button></div></article>'; };
  main.innerHTML = '<div class="page-head sec-page-head"><div><div class="sec-eyebrow">Secretarial Office / Office Administration</div><h1>Secretarial Reports</h1><div class="meta">Live operational reports for records, reception, workflow, compliance and audit.</div></div><div class="head-actions"><button class="btn line sm" id="secReportsBack">Back to Secretarial</button><button class="btn line sm" id="secReportSchedules">Schedules</button><button class="btn sm" id="secReportBuilder">Custom report</button></div></div>'+statCards+'<div class="panel sec-report-toolbar"><label class="sec-search"><span>Search reports</span><input id="secReportSearch" value="'+secReportEsc(state.search)+'" placeholder="Search reports"></label><label class="field sec-report-category-filter"><span>Category</span><select id="secReportCategory"><option value="">All categories</option>'+SECRETARIAL_REPORT_CATEGORIES.map(category=>'<option value="'+secReportEsc(category)+'" '+(state.category===category?'selected':'')+'>'+secReportEsc(category)+'</option>').join('')+'</select></label><label class="sec-archive-toggle"><input type="checkbox" id="secReportFavoritesOnly" '+(state.favoritesOnly?'checked':'')+'> Favorites only</label></div>'+(favorites.length ? '<section class="sec-report-section sec-report-tone-favorites"><div class="sec-section-heading"><div><h2>Favorite reports</h2><div class="panel-sub">Your most-used report shortcuts.</div></div></div><div class="sec-report-grid">'+favorites.map(card).join('')+'</div></section>' : '')+(groups.map(group=>'<section class="sec-report-section sec-report-tone-'+secReportTone(group.category)+'"><div class="sec-section-heading"><div><h2>'+secReportEsc(group.category)+'</h2><div class="panel-sub">'+group.reports.length+' report'+(group.reports.length===1?'':'s')+'</div></div></div><div class="sec-report-grid">'+group.reports.map(card).join('')+'</div></section>').join('') || '<div class="panel"><div class="sec-empty-cell">No reports match the current search.</div></div>')+quickLinksMarkup;
  document.getElementById('secReportsBack').onclick = ()=>{ App.secretarialSection='dashboard'; renderSecretarial(); };
  document.getElementById('secReportSchedules').onclick = openSecretarialReportScheduleBuilder;
  document.getElementById('secReportBuilder').onclick = openSecretarialReportBuilder;
  optionalChangeTarget('secReportCategory').onchange = event=>{ state.category=event.target.value; renderSecretarialReportsCenter(); };
  optionalChangeTarget('secReportFavoritesOnly').onchange = event=>{ state.favoritesOnly=event.target.checked; renderSecretarialReportsCenter(); };
  document.getElementById('secReportSearch').oninput = event=>{ const input=event.target; const value=input.value; rerenderPreservingInput(input,()=>{state.search=value; return renderSecretarialReportsCenter();},'#secReportSearch'); };
  document.querySelectorAll('[data-sec-report-favorite]').forEach(button=>button.onclick=()=>secReportToggleFavorite(button.dataset.secReportFavorite));
  document.querySelectorAll('[data-sec-report-open]').forEach(button=>button.onclick=()=>renderSecretarialReportView(button.dataset.secReportOpen));
  document.querySelectorAll('[data-sec-report-quick-link]').forEach(button=>button.onclick=async()=>{
    const key=button.dataset.secReportQuickLink;
    if(SECRETARIAL_REPORT_CATEGORIES.includes(key)){
      state.category=key;
      state.search='';
      state.favoritesOnly=false;
      App.secretarialSection='officeReports';
      await goPage('secretarial');
    }else if(key==='secretarialReports'){
      App.secretarialSection='officeReports';
      await goPage('secretarial');
    }else{
      await goPage(key);
    }
  });
  const quickToggle=document.querySelector('[data-sec-report-quick-toggle]');
  if(quickToggle) quickToggle.onclick=()=>{
    App.secretarialQuickLinksCollapsed=!App.secretarialQuickLinksCollapsed;
    renderSecretarialReportsCenter();
  };
  secReportWireQuickDock();
}

async function renderSecretarialReportView(reportId){
  const registry = await secReportRegistryWithCustom();
  const def = registry.find(item=>item.id===reportId);
  if(!def) return renderSecretarialReportsCenter();
  App.secretarialReportViewState = App.secretarialReportViewState || {};
  const viewState = App.secretarialReportViewState[def.id] = App.secretarialReportViewState[def.id] || {filters:{},search:'',page:1,pageSize:25};
  const data = await secReportsLoadData();
  const allRows = secReportRows(def,data,viewState.filters);
  const search = String(viewState.search || '').toLowerCase();
  const filteredRows = search ? allRows.filter(row=>def.columns.some(column=>secReportDisplayValue(row[column.key],column.key).toLowerCase().includes(search))) : allRows;
  const totalPages = Math.max(1,Math.ceil(filteredRows.length/viewState.pageSize));
  viewState.page = Math.min(Math.max(1,viewState.page),totalPages);
  const pageRows = filteredRows.slice((viewState.page-1)*viewState.pageSize,viewState.page*viewState.pageSize);
  const main = document.getElementById('mainArea');
  const viewPrefs = await secReportPreferences();
  const favoriteLabel = viewPrefs.favorites[def.id] ? 'Remove favorite' : 'Add favorite';
  const tableHead = def.columns.map(column=>'<th class="'+(column.left?'left':'')+'">'+secReportEsc(column.label)+'</th>').join('');
  const tableBody = pageRows.map(row=>'<tr>'+def.columns.map(column=>'<td class="'+(column.left?'left':'')+'">'+secReportEsc(secReportDisplayValue(row[column.key],column.key))+'</td>').join('')+'</tr>').join('');
  main.innerHTML = '<div class="page-head sec-page-head"><div><div class="sec-eyebrow">Secretarial Reports / '+secReportEsc(def.category)+'</div><h1>'+secReportEsc(def.name)+'</h1><div class="meta">'+secReportEsc(def.description)+'</div></div><div class="head-actions"><button class="btn line sm" id="secReportViewBack">Reports center</button><button class="btn line sm" id="secReportFavorite">'+favoriteLabel+'</button><button class="btn line sm" id="secReportSaveFilter">Save filter</button><button class="btn sm" id="secReportPrint">Print</button></div></div><div class="panel sec-report-filter-panel"><div class="sec-report-filter-grid">'+secReportFilterMarkup(def,allRows,viewState.filters)+'</div><div class="sec-report-filter-actions"><button class="btn sm" id="secReportApply">Apply filters</button><button class="btn line sm" id="secReportReset">Reset</button><span class="sec-report-filter-summary">'+secReportEsc(secReportFiltersSummary(def,viewState.filters))+'</span></div></div><div class="stat-grid sec-report-view-stats"><div class="stat-card"><div class="label">Matching records</div><div class="value">'+filteredRows.length+'</div></div><div class="stat-card"><div class="label">Report source</div><div class="value sec-report-stat-text">'+secReportEsc(SECRETARIAL_REPORT_SOURCE_LABELS[def.source] || def.source)+'</div></div><div class="stat-card"><div class="label">Generated</div><div class="value sec-report-stat-text">'+secReportToday()+'</div></div></div><div class="panel"><div class="sec-workspace-toolbar"><label class="sec-search"><span>Search results</span><input id="secReportResultSearch" value="'+secReportEsc(viewState.search)+'" placeholder="Search within report"></label><span class="sec-record-count">'+filteredRows.length+' record'+(filteredRows.length===1?'':'s')+'</span><div class="sec-report-export-actions"><button class="btn line sm" id="secReportExcel">Excel</button><button class="btn line sm" id="secReportCsv">CSV</button><button class="btn line sm" id="secReportPdf">PDF</button></div></div><div class="table-wrap"><table class="sec-table"><thead><tr>'+tableHead+'</tr></thead><tbody>'+ (tableBody || '<tr><td colspan="'+def.columns.length+'" class="sec-empty-cell">No matching records.</td></tr>') +'</tbody></table></div><div class="sec-pagination"><span>Page '+viewState.page+' of '+totalPages+'</span><select id="secReportPageSize"><option value="25" '+(viewState.pageSize===25?'selected':'')+'>25 / page</option><option value="50" '+(viewState.pageSize===50?'selected':'')+'>50 / page</option><option value="100" '+(viewState.pageSize===100?'selected':'')+'>100 / page</option></select><button class="btn line sm" id="secReportPrev" '+(viewState.page<=1?'disabled':'')+'>Prev</button><button class="btn line sm" id="secReportNext" '+(viewState.page>=totalPages?'disabled':'')+'>Next</button></div></div>';
  document.getElementById('secReportViewBack').onclick = ()=>renderSecretarialReportsCenter();
  document.getElementById('secReportFavorite').onclick = ()=>secReportToggleFavorite(def.id);
  document.getElementById('secReportSaveFilter').onclick = async ()=>{
    const saved = await DB.get('secretarial:savedReportFilters',[]);
    saved.unshift({id:'filter_'+Date.now().toString(36),reportId:def.id,report:def.name,filters:viewState.filters,user:secReportUserKey(),savedAt:new Date().toISOString()});
    await DB.set('secretarial:savedReportFilters',saved.slice(0,100));
    alert('Filter saved.');
  };
  document.getElementById('secReportApply').onclick = ()=>{
    const next = {};
    const from=document.getElementById('secReportFrom'); const to=document.getElementById('secReportTo');
    if(from) next.from=from.value; if(to) next.to=to.value;
    document.querySelectorAll('[data-sec-report-filter]').forEach(control=>{if(control.value) next[control.dataset.secReportFilter]=control.value;});
    viewState.filters=next; viewState.page=1; renderSecretarialReportView(def.id);
  };
  document.getElementById('secReportReset').onclick = ()=>{viewState.filters={}; viewState.page=1; renderSecretarialReportView(def.id);};
  document.getElementById('secReportResultSearch').oninput = event=>{const input=event.target; const value=input.value; rerenderPreservingInput(input,()=>{viewState.search=value; viewState.page=1; return renderSecretarialReportView(def.id);},'#secReportResultSearch');};
  optionalChangeTarget('secReportPageSize').onchange = event=>{viewState.pageSize=Number(event.target.value); viewState.page=1; renderSecretarialReportView(def.id);};
  document.getElementById('secReportPrev').onclick = ()=>{viewState.page--; renderSecretarialReportView(def.id);};
  document.getElementById('secReportNext').onclick = ()=>{viewState.page++; renderSecretarialReportView(def.id);};
  const exportRows = filteredRows.map(row=>def.columns.map(column=>secReportDisplayValue(row[column.key],column.key)));
  document.getElementById('secReportExcel').onclick = async ()=>{Export.toExcel(def.columns.map(column=>column.label),exportRows,'secretarial_'+def.id,'Report'); await secReportMarkUsed(def,'Excel',filteredRows.length,viewState.filters);};
  document.getElementById('secReportCsv').onclick = async ()=>{if(typeof Export.toCSV==='function') Export.toCSV(def.columns.map(column=>column.label),exportRows,'secretarial_'+def.id); await secReportMarkUsed(def,'CSV',filteredRows.length,viewState.filters);};
  document.getElementById('secReportPdf').onclick = async ()=>{Export.toPDF(def.name,def.columns.map(column=>column.label),exportRows,'secretarial_'+def.id); await secReportMarkUsed(def,'PDF',filteredRows.length,viewState.filters);};
  document.getElementById('secReportPrint').onclick = async ()=>{Export.printSection(secReportPrintHtml(def,filteredRows,viewState.filters),def.name,def.columns.length>7?'landscape':'portrait'); await secReportMarkUsed(def,'Print',filteredRows.length,viewState.filters);};
}
