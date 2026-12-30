const ROLES = [
  'Developer', 'Super Administrator', 'Administrator', 'Head Teacher', 'Accountant', 'Bursar',
  'Finance Officer', 'Auditor', 'Procurement Officer', 'Store Manager', 'HR', 'Secretary',
  'Senior Secretary', 'Head Secretary', 'Teacher', 'Data Entry Clerk', 'Parent', 'Student',
];

export default function RegisterForm() {
  return (
    <div id="authRegisterPane" style={{ display: 'none' }}>
      <div className="field"><label>Full name</label><input type="text" id="regName" placeholder="e.g. Chanda Mwale" /></div>
      <div className="field"><label>Username</label><input type="text" id="regUsername" autoComplete="username" placeholder="letters, numbers, no spaces" /></div>
      <div className="field"><label>Email address</label><input type="email" id="regEmail" autoComplete="email" placeholder="you@example.com — used for password recovery" /></div>
      <div className="field"><label>Password</label><input type="password" id="regPassword" autoComplete="new-password" placeholder="min. 6 characters" /></div>
      <div className="field"><label>Confirm password</label><input type="password" id="regPasswordConfirm" autoComplete="new-password" /></div>
      <div className="field"><label>Date of birth</label><input type="date" id="regDob" /></div>
      <div className="field"><label>NRC number</label><input type="text" id="regNrc" placeholder="e.g. 123456/78/1" /></div>
      <div className="login-note" style={{ margin: '-4px 0 10px' }}>
        Your email is used to send you a password reset link if you forget your password. Date of birth and NRC are a backup identity check an approver can use if you ever lose access to that email.
      </div>
      <div className="field">
        <label>Role</label>
        <select id="regRole" defaultValue="Administrator">
          {ROLES.map((role) => <option key={role}>{role}</option>)}
        </select>
      </div>
      <button className="btn" style={{ width: '100%', justifyContent: 'center' }} id="registerBtn">Create account</button>
    </div>
  );
}
