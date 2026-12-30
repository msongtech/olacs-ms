/* =====================================================================================
   CLASS CONFIGURATION
===================================================================================== */
const CLASS_ORDER = ['BABY','MIDDLE','RECEPTION','GRADE 1','GRADE 2','GRADE 3','GRADE 4','GRADE 5','GRADE 6','GRADE 7'];
const MOCK_ORDER = ['CHILENJE','PRISCA','JOINT'];
const ALL_CLASS_ORDER = CLASS_ORDER.concat(MOCK_ORDER);
const CLASS_LABEL = {
  'BABY':'Baby Class','MIDDLE':'Middle Class','RECEPTION':'Reception','GRADE 1':'Grade 1','GRADE 2':'Grade 2',
  'GRADE 3':'Grade 3','GRADE 4':'Grade 4','GRADE 5':'Grade 5','GRADE 6':'Grade 6','GRADE 7':'Grade 7',
  'CHILENJE':'Grade 7 &middot; Chilenje Exam','PRISCA':'Grade 7 &middot; Prisca Exam','JOINT':'Grade 7 &middot; Joined Exam'
};
// Which classes use the upper grading system (marks out of 150, best six).
// Default: Grades 4-7 and the Grade 7 mocks. Custom choices apply only while switched on in Settings.
const BEST_SIX_CLASSES = new Set(['GRADE 4','GRADE 5','GRADE 6','GRADE 7','CHILENJE','PRISCA','JOINT']);
// Terms up to 2026 keep the scale their marks were entered on (Grade 4 out of 100),
// so changing the rules never rewrites past results.
function isEarlierGradingTerm(termId){
  const meta = typeof DB !== 'undefined' && DB.store && DB.store['db:meta'];
  const term = meta && (meta.terms || []).find(t => t.id === termId);
  const year = term && Number((String(term.academicYear || '').match(/20\d\d/) || String(term.name || '').match(/20\d\d/) || [])[0]);
  return !!year && year <= 2026;
}
BEST_SIX_CLASSES.has = function(ck, termId){
  if(isEarlierGradingTerm(termId || (typeof App !== 'undefined' && App.currentTermId))) return ck !== 'GRADE 4' && Set.prototype.has.call(this, ck);
  const custom = SETTINGS && SETTINGS.customGrading;
  const chosen = custom && custom.enabled && custom.classes && custom.classes[ck];
  return chosen ? chosen === 'upper' : Set.prototype.has.call(this, ck);
};
// Fee-structure sections (used by Default Fee Structures in Settings and by the
// Financial Department's "Apply default" action on the Fee Structure page).
const NURSERY_FEE_CLASSES = ['BABY','MIDDLE','RECEPTION'];
const PRIMARY_FEE_CLASSES = ['GRADE 1','GRADE 2','GRADE 3','GRADE 4','GRADE 5','GRADE 6','GRADE 7'];
function feeSectionForClass(ck){
  if(NURSERY_FEE_CLASSES.includes(ck)) return 'nursery';
  if(PRIMARY_FEE_CLASSES.includes(ck)) return 'primary';
  return null;
}
function feeSectionLabel(section){ return section==='nursery' ? 'Nursery Section' : section==='primary' ? 'Primary Section' : ''; }
// In-memory fallback so deployments saved before this feature existed don't crash — mirrors normalizeRoleMenuSettings().
function ensureDefaultFeeStructures(){
  if(!SETTINGS) return;
  SETTINGS.defaultFeeStructures = SETTINGS.defaultFeeStructures || { nursery:[], primary:[] };
  SETTINGS.defaultFeeStructures.nursery = SETTINGS.defaultFeeStructures.nursery || [];
  SETTINGS.defaultFeeStructures.primary = SETTINGS.defaultFeeStructures.primary || [];
}
const SUBJECT_NAME = {
  'ENG':'English','MAT':'Mathematics','MATH':'Mathematics','SCI':'Science','SS':'Social Studies',
  'SME':'Social & Moral Ed.','S.M.E':'Social & Moral Ed.','C.T.S':'Creative & Tech. Studies',
  'I.C.T':'ICT','FR':'French','FRE':'French','CIN':'Civics','E.A':'Expressive Arts',
  'H.E':'Home Economics','T.S':'Technology Studies','SP1':'Special Paper 1','S.P1':'Special Paper 1',
  'SP2':'Special Paper 2','S.P2':'Special Paper 2','Pre- Maths & Science':'Pre-Maths & Science','H.W':'Handwriting'
};
const DEFAULT_CLASS_SUBJECTS = {
  'BABY': ['ENG','Pre- Maths & Science','S.M.E','C.T.S','H.W'],
  'MIDDLE': ['ENG','Pre- Maths & Science','S.M.E','C.T.S','H.W'],
  'RECEPTION': ['ENG','Pre- Maths & Science','S.M.E','C.T.S','H.W'],
  'GRADE 1': ['ENG','MAT','SCI','S.M.E','C.T.S','I.C.T','FR','CIN'],
  'GRADE 2': ['ENG','MAT','SCI','SME','C.T.S','I.C.T','FR','CIN'],
  'GRADE 3': ['ENG','MAT','SCI','SS','C.T.S','I.C.T','FRE','CIN'],
  'GRADE 4': ['ENG','MAT','SCI','SS','E.A','H.E','T.S','I.C.T','FRE','CIN','SP1','SP2'],
  'GRADE 5': ['ENG','MAT','SCI','SS','E.A','H.E','T.S','S.P1','S.P2','FRE','CIN'],
  'GRADE 6': ['ENG','MAT','SCI','SS','E.A','H.E','T.S','CIN','SP1','SP2','FRE'],
  'GRADE 7': ['ENG','SS','MATH','SCI','E.A','H.E','T.S','CIN','S.P1','S.P2'],
  'CHILENJE': ['ENG','SS','MATH','SCI','E.A','H.E','T.S','CIN','S.P1','S.P2'],
  'PRISCA': ['ENG','SS','MATH','SCI','E.A','H.E','T.S','CIN','S.P1','S.P2'],
  'JOINT': ['ENG','SS','MATH','SCI','E.A','H.E','T.S','CIN','S.P1','S.P2']
};
// dynamic subjects (editable in Settings) fall back to defaults, merged at boot
let CLASS_SUBJECTS = JSON.parse(JSON.stringify(DEFAULT_CLASS_SUBJECTS));
// classes whose report card should hide subjects with no marks
const DYNAMIC_REPORT_CLASSES = new Set(['GRADE 4','GRADE 5','GRADE 6','GRADE 7','CHILENJE','PRISCA','JOINT']);

function subjName(code){ return (SETTINGS && SETTINGS.subjectFullNames && SETTINGS.subjectFullNames[code]) || SUBJECT_NAME[code] || code; }
function uid(){ return 'p_'+Math.random().toString(36).slice(2,10)+Date.now().toString(36); }

/* =====================================================================================
   ROLE / PERMISSION MODULE (cosmetic — see login note)
===================================================================================== */
const ALL_NAV_KEYS = ['dashboard','finance','financereports','financegl','financecash','procurement','inventory','assetmanagement','financepayroll','enrollment','examinations','scoreentry','markschedule','reports','masteranalysis','schoolintelligence','academicrecords','attendance','pupilattendance','teachers','classes','subjects','rankings','trends','promotion','subjectallocation','teacherallocation','timetable','invigilation','parents','studenthistory','secretarial','notifications','comms','liveserver','settings','devbackend','logout',
  'rep_enrolled','rep_register','rep_parents','rep_academic','rep_attendance_pupils','rep_attendance_teachers','rep_teachers','rep_subjects','rep_classes','rep_users'];
const REPORT_NAV_KEYS = ['rep_enrolled','rep_register','rep_parents','rep_academic','rep_attendance_pupils','rep_attendance_teachers','rep_teachers','rep_subjects','rep_classes','rep_users'];
const SECRETARIAL_MODULE_KEYS = [
  'dashboard','schoolProfile','studentRecords','admissions','parents','staff','correspondence','communication','calls','contacts',
  'documents','letters','visitors','appointments','meetings','calendar','requests','complaints','tasks','workflow',
  'examinations','attendance','reports','inventory','assets','compliance','archive','officeReports','importHistory','security','audit'
];
const SECRETARIAL_PERMISSION_KEYS = SECRETARIAL_MODULE_KEYS.map(key=>`secretarial:${key}`);
function secretarialPermissionKey(key){ return `secretarial:${key}`; }
const SECRETARIAL_ROLE_PERMISSIONS = {
  Administrator: SECRETARIAL_MODULE_KEYS.slice(),
  'Head Teacher': SECRETARIAL_MODULE_KEYS.slice(),
  Secretary: SECRETARIAL_MODULE_KEYS.slice(),
  'Senior Secretary': SECRETARIAL_MODULE_KEYS.slice(),
  'Head Secretary': SECRETARIAL_MODULE_KEYS.slice(),
  HR: ['dashboard','schoolProfile','staff','correspondence','communication','contacts','documents','letters','requests','complaints','tasks','compliance','archive','officeReports','audit']
};
const DEFAULT_ROLE_MENU = {
  'Developer': 'all',
  'Super Administrator': 'all',
  'Administrator': ['dashboard','finance','financereports','financegl','financecash','procurement','inventory','assetmanagement','financepayroll','enrollment','examinations','scoreentry','markschedule','reports','masteranalysis','schoolintelligence','academicrecords','attendance','pupilattendance','teachers','classes','subjects','settings','rankings','trends','promotion','subjectallocation','teacherallocation','timetable','invigilation','parents','studenthistory','secretarial','notifications','comms','liveserver','logout',
    'rep_enrolled','rep_register','rep_parents','rep_academic','rep_attendance_pupils','rep_attendance_teachers','rep_teachers','rep_subjects','rep_classes','rep_users'],
  'Head Teacher': ['dashboard','finance','financereports','financegl','financecash','procurement','inventory','assetmanagement','financepayroll','examinations','scoreentry','markschedule','reports','masteranalysis','schoolintelligence','academicrecords','attendance','pupilattendance','teachers','classes','subjects','rankings','trends','promotion','subjectallocation','teacherallocation','timetable','invigilation','parents','studenthistory','secretarial','notifications','comms','logout',
    'rep_enrolled','rep_register','rep_parents','rep_academic','rep_attendance_pupils','rep_attendance_teachers','rep_teachers','rep_subjects','rep_classes'],
  'Accountant': ['dashboard','finance','financereports','financegl','financecash','procurement','inventory','assetmanagement','financepayroll','reports','notifications','comms','logout'],
  'Bursar': ['dashboard','finance','financereports','financegl','financecash','procurement','inventory','assetmanagement','financepayroll','enrollment','parents','reports','notifications','comms','logout'],
  'Finance Officer': ['dashboard','finance','financereports','financegl','financecash','procurement','inventory','assetmanagement','financepayroll','reports','notifications','comms','logout'],
  'Auditor': ['dashboard','finance','financereports','financegl','financecash','procurement','inventory','assetmanagement','financepayroll','reports','notifications','comms','logout'],
  'Procurement Officer': ['dashboard','finance','financereports','financegl','financecash','procurement','inventory','assetmanagement','financepayroll','reports','notifications','comms','logout'],
  'Store Manager': ['dashboard','finance','financereports','financegl','financecash','procurement','inventory','assetmanagement','financepayroll','notifications','comms','logout'],
  'HR': ['dashboard','teachers','attendance','reports','secretarial','notifications','comms','logout'],
  'Secretary': ['dashboard','secretarial','enrollment','parents','teachers','reports','notifications','comms','logout'],
  'Senior Secretary': ['dashboard','secretarial','enrollment','parents','teachers','reports','notifications','comms','logout'],
  'Head Secretary': ['dashboard','secretarial','enrollment','parents','teachers','reports','notifications','comms','logout'],
  'Teacher': ['dashboard','examinations','scoreentry','markschedule','reports','attendance','pupilattendance','classes','rankings','timetable','invigilation','notifications','comms','logout','rep_academic'],
  'Data Entry Clerk': ['dashboard','examinations','scoreentry','markschedule','enrollment','notifications','comms','logout'],
  'Parent': ['dashboard','reports','notifications','logout'],
  'Student': ['dashboard','reports','notifications','logout']
};
// role menu can be edited at runtime from User Management; falls back to defaults.
// Existing v5.2 deployments may already have a saved roleMenu, so v6.0-only roles and
// the Finance ERP entry are merged in without requiring a manual settings reset.
const FINANCE_DEFAULT_ROLES = new Set(['Administrator','Head Teacher','Accountant','Bursar','Finance Officer','Auditor','Procurement Officer','Store Manager']);
const PROCUREMENT_DEFAULT_ROLES = new Set(['Administrator','Head Teacher','Accountant','Bursar','Finance Officer','Auditor','Procurement Officer','Store Manager']);
const ASSET_DEFAULT_ROLES = new Set(['Administrator','Head Teacher','Accountant','Bursar','Finance Officer','Auditor','Procurement Officer','Store Manager']);
const INVENTORY_DEFAULT_ROLES = new Set(['Administrator','Head Teacher','Accountant','Bursar','Finance Officer','Auditor','Procurement Officer','Store Manager']);
const SECRETARIAL_DEFAULT_ROLES = new Set(['Administrator','Head Teacher','HR','Secretary','Senior Secretary','Head Secretary']);
const FINANCE_DEPARTMENT_NAV_KEYS = ['finance','financereports','financegl','financecash','procurement','inventory','assetmanagement','financepayroll'];
const EXAMS_DEFAULT_ROLES = new Set(['Developer','Super Administrator','Administrator','Head Teacher','Teacher','Data Entry Clerk']);
const EXAMS_NAV_KEYS = ['examinations','scoreentry'];
const PUPIL_ATT_DEFAULT_ROLES = new Set(['Administrator','Head Teacher','Teacher']);
const COMMS_DEFAULT_ROLES = new Set(['Super Administrator','Administrator','Head Teacher','Accountant','Bursar','Finance Officer','Auditor','Procurement Officer','Store Manager','HR','Secretary','Senior Secretary','Head Secretary','Teacher','Data Entry Clerk']);
function currentRoleMenu(){
  const saved = (SETTINGS && SETTINGS.roleMenu) || {};
  const out = {};
  Object.keys(DEFAULT_ROLE_MENU).forEach(role=>{
    // Developer is a protected, independent system role and always keeps full access.
    if(role === 'Developer') { out[role] = 'all'; return; }
    const val = saved[role] !== undefined ? saved[role] : DEFAULT_ROLE_MENU[role];
    if(val === 'all') out[role] = 'all';
    else {
      out[role] = Array.isArray(val) ? val.slice() : [];
      if(FINANCE_DEFAULT_ROLES.has(role)){
        FINANCE_DEPARTMENT_NAV_KEYS.forEach((key, idx)=>{
          if(!out[role].includes(key)) out[role].splice(Math.min(1 + idx, out[role].length), 0, key);
        });
      }
      if(PROCUREMENT_DEFAULT_ROLES.has(role) && !out[role].includes('procurement')) out[role].splice(Math.min(2, out[role].length), 0, 'procurement');
      if(ASSET_DEFAULT_ROLES.has(role) && !out[role].includes('assetmanagement')) out[role].splice(Math.min(3, out[role].length), 0, 'assetmanagement');
      if(INVENTORY_DEFAULT_ROLES.has(role) && !out[role].includes('inventory')) out[role].splice(Math.min(4, out[role].length), 0, 'inventory');
      if(EXAMS_DEFAULT_ROLES.has(role)){
        EXAMS_NAV_KEYS.forEach((key, idx)=>{
          if(!out[role].includes(key)) out[role].splice(Math.min(2 + idx, out[role].length), 0, key);
        });
      }
      if(PUPIL_ATT_DEFAULT_ROLES.has(role) && !out[role].includes('pupilattendance')){
        const at = out[role].indexOf('attendance');
        out[role].splice(at >= 0 ? at + 1 : Math.min(6, out[role].length), 0, 'pupilattendance');
      }
      if(SECRETARIAL_DEFAULT_ROLES.has(role) && !out[role].includes('secretarial')) out[role].splice(Math.min(5, out[role].length), 0, 'secretarial');
      if(COMMS_DEFAULT_ROLES.has(role) && !out[role].includes('comms')) out[role].splice(Math.min(out[role].length, out[role].indexOf('notifications') >= 0 ? out[role].indexOf('notifications') + 1 : out[role].length), 0, 'comms');
      const secretarialPermissions = SECRETARIAL_ROLE_PERMISSIONS[role] || [];
      secretarialPermissions.forEach(key=>{
        const permission = secretarialPermissionKey(key);
        if(!out[role].includes(permission)) out[role].push(permission);
      });
      if(secretarialPermissions.length && !out[role].includes('secretarial')) out[role].push('secretarial');
      // Super Administrators must retain Settings so they can continue managing users.
      if(role === 'Super Administrator' && !out[role].includes('settings')) out[role].push('settings');
      if(role === 'Super Administrator' && !out[role].includes('logout')) out[role].push('logout');
    }
  });
  Object.keys(saved).forEach(role=>{ if(out[role] === undefined) out[role] = saved[role]; });
  Object.keys(out).forEach(role=>{
    if(!Array.isArray(out[role])) return;
    if(out[role].includes('bulkScoreUpload') && !out[role].includes('scoreentry')) out[role].push('scoreentry');
    out[role] = out[role].filter(key=>key !== 'bulkScoreUpload');
  });
  return out;
}
function normalizeRoleMenuSettings(){
  if(SETTINGS) SETTINGS.roleMenu = currentRoleMenu();
}
function roleAllows(key){
  // Guests (awaiting approval) see the dashboard only.
  if(App.session && (App.session.role==='Guest' || App.session.status==='Pending Approval')) return key==='dashboard' || key==='logout';
  // Deleted pupils: administrators only, whatever the permission table says.
  if(key==='recovery') return !!App.session && ['Developer','Super Administrator','Administrator'].includes(App.session.role);
  if(App.maintenanceMode && App.session && !['Developer','Super Administrator'].includes(App.session.role) && key!=='logout') return false;
  if(!App.session) return true;
  if(key==='devbackend') return App.session.role === 'Developer';
  const allowed = currentRoleMenu()[App.session.role];
  if(allowed === 'all') return true;
  return allowed && allowed.includes(key);
}

/* =====================================================================================
   NAVIGATION DEFINITION (sidebar)
===================================================================================== */
// Sidebar order: Academic groups first (each with its own group name), then the
// Finance Department, then Administration, and finally System (Comms / Settings /
// Developer Backend) right at the bottom, followed only by Logout. Existing groups retain their
// order; the Administration group now also exposes the Secretarial Office module.
const NAV_GROUPS = [
  {label:'Academic Overview', collapsible:true, groupKey:'academic_overview', items:[
    {key:'dashboard', ic:'&#9670;', label:'Dashboard'},
    {key:'enrollment', ic:'&#128100;', label:'Enrollment'},
    {key:'schoolintelligence', ic:'&#129504;', label:'School Intelligence'},
  ]},
  {label:'EXAMS', collapsible:true, groupKey:'exams', items:[
    {key:'examinations', ic:'&#128221;', label:'Exams'},
    {key:'scoreentry', ic:'&#9998;', label:'Score Entry'},
    {key:'markschedule', ic:'&#9776;', label:'Class Summary'},
    {key:'reports', ic:'&#128196;', label:'Report Cards'},
    {key:'masteranalysis', ic:'&#128202;', label:'Master Analysis'},
    {key:'academicrecords', ic:'&#128197;', label:'Academic Records'},
  ]},
  {label:'Academic Management', collapsible:true, groupKey:'academic_management', items:[
    {key:'attendance', ic:'&#10003;', label:'Attendance'},
    {key:'pupilattendance', ic:'&#9745;', label:'Pupils Attendance'},
    {key:'teachers', ic:'&#127891;', label:'Teachers'},
    {key:'classes', ic:'&#127979;', label:'Classes'},
    {key:'subjects', ic:'&#128218;', label:'Subjects'},
    {key:'rankings', ic:'&#127942;', label:'Class Rankings'},
    {key:'trends', ic:'&#128200;', label:'Performance Trends'},
  ]},
  {label:'Academic Operations', collapsible:true, groupKey:'academic_operations', items:[
    {key:'promotion', ic:'&#8593;', label:'Student Promotion'},
    {key:'subjectallocation', ic:'&#128209;', label:'Subject Allocation'},
    {key:'teacherallocation', ic:'&#128100;', label:'Teacher Allocation'},
    {key:'timetable', ic:'&#128337;', label:'Timetable'},
    {key:'invigilation', ic:'&#128065;', label:'Invigilation Timetable'},
    {key:'parents', ic:'&#128101;', label:'Parent Records'},
    {key:'studenthistory', ic:'&#128218;', label:'Student History'},
  ]},
  {label:'Academic Reports', collapsible:true, groupKey:'reports_group', items:[
    {key:'rep_enrolled', ic:'&#128100;', label:'Enrolled Pupils'},
    {key:'rep_register', ic:'&#128218;', label:'Pupil Register'},
    {key:'rep_parents', ic:'&#128101;', label:'Parents'},
    {key:'rep_academic', ic:'&#128202;', label:'Academic Reports'},
    {key:'rep_attendance_pupils', ic:'&#10003;', label:'Pupil Attendance'},
    {key:'rep_attendance_teachers', ic:'&#128337;', label:'Teacher Attendance'},
    {key:'rep_teachers', ic:'&#127891;', label:'Teachers'},
    {key:'rep_subjects', ic:'&#128218;', label:'Subjects'},
    {key:'rep_classes', ic:'&#127979;', label:'Classes'},
    {key:'rep_users', ic:'&#128100;', label:'Users'},
  ]},
  {label:'Finance Department', collapsible:true, groupKey:'finance_department', items:[
    {key:'finance', ic:'&#128176;', label:'Fees & Finance'},
    {key:'financereports', ic:'&#128202;', label:'Financial Reports'},
    {key:'financegl', ic:'&#128202;', label:'General Ledger'},
    {key:'financecash', ic:'&#128179;', label:'Cash & Bank'},
    {key:'procurement', ic:'&#128722;', label:'Procurement'},
    {key:'inventory', ic:'&#128451;', label:'Inventory'},
    {key:'assetmanagement', ic:'&#128230;', label:'Fixed Assets'},
    {key:'financepayroll', ic:'&#128188;', label:'Payroll'},
  ]},
  {label:'Administration', collapsible:true, groupKey:'administration', items:[
    {key:'secretarial', ic:'&#128188;', label:'Secretarial Office'},
    {key:'notifications', ic:'&#128276;', label:'Notifications'},
    {key:'liveserver', ic:'&#128225;', label:'Live Server'},
  ]},
  {label:'System', collapsible:true, groupKey:'system', items:[
    {key:'comms', ic:'&#128172;', label:'Comms'},
    {key:'recovery', ic:'&#9851;', label:'Deleted Pupils'},
    {key:'settings', ic:'&#9881;', label:'Settings'},
    {key:'devbackend', ic:'&#128187;', label:'Developer Backend'},
  ]},
  {label:'', items:[
    {key:'logout', ic:'&#10132;', label:'Logout'},
  ]}
];
const PLACEHOLDER_PAGES = {};

/* =====================================================================================
   APP STATE
===================================================================================== */
let SETTINGS = null;
let App = {
  session: null,
  terms: [], currentTermId: null,
  page: 'dashboard',
  currentClass: 'GRADE 1',
  search: '',
  data: {},
  bulkEdit: false,
  sort: {col:'name', dir:1},
  sidebarCollapsed: false,
};

async function loadClassData(termId, classKey){
  App.data[termId] = App.data[termId] || {};
  if(App.data[termId][classKey]) return App.data[termId][classKey];
  const key = `students:${termId}:${classKey}`;
  const arr = await DB.get(key, []);
  App.data[termId][classKey] = arr;
  return arr;
}
async function saveClassData(termId, classKey){
  await DB.set(`students:${termId}:${classKey}`, App.data[termId][classKey]);
}
