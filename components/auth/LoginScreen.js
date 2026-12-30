import RegisterForm from './RegisterForm';

const tab = { flex: 1, textAlign: 'center', padding: '9px 0', cursor: 'pointer', fontSize: '12.5px', fontWeight: 600 };
const wide = { width: '100%', justifyContent: 'center' };

export default function LoginScreen() {
  return (
    <div id="loginScreen" className="login-screen" style={{ display: 'none' }}>
      <div className="login-card">
        <div className="crest-mark">HS</div>
        <h1>Handmaid Sisters</h1>
        <div className="sub">School Management System</div>

        <div className="auth-tabs" style={{ display: 'flex', gap: 4, margin: '16px 0 6px', borderBottom: '1px solid var(--line)' }}>
          <div className="auth-tab active" data-authtab="login" style={{ ...tab, borderBottom: '2px solid var(--maroon)' }}>Log in</div>
          <div className="auth-tab" data-authtab="register" style={{ ...tab, color: 'var(--ink-soft)', borderBottom: '2px solid transparent' }}>Create account</div>
        </div>

        <div id="authError" style={{ display: 'none', background: '#7A2020', color: '#fff', fontSize: 12, padding: '8px 10px', borderRadius: 8, marginBottom: 10 }} />

        <div id="authLoginPane">
          <div className="field"><label>Username or email</label><input type="text" id="loginUsername" autoComplete="username" placeholder="e.g. SonGwe" /></div>
          <div className="field"><label>Password</label><input type="password" id="loginPassword" autoComplete="current-password" placeholder="••••••••" /></div>
          <button className="btn" style={wide} id="loginBtn">Log in</button>
          <button type="button" className="btn" style={{ ...wide, marginTop: 8 }} id="googleBtn">Continue with Google</button>
          <div style={{ textAlign: 'center', marginTop: 10 }}>
            <a href="#" id="forgotPasswordLink" style={{ fontSize: 12, color: 'var(--ink-soft)', textDecoration: 'underline' }}>Forgot your password?</a>
          </div>
        </div>

        <RegisterForm />
      </div>
    </div>
  );
}
