/* =====================================================================================
   AUTH.JS — real username/password accounts via Supabase Auth
   Supabase Auth needs an email, not a bare username, so registration now collects a
   real email address directly, and a small public lookup collection (username_index)
   maps "username" -> that real email so the rest of the app can keep letting people
   type only a username to log in. Passwords are handled entirely by Supabase (hashed,
   stored, verified server-side) — this app never sees or stores a password itself.
   Accounts created before this existed have no real email on file yet and fall back to
   the old synthetic "username@ecole-ms.local" address until they go through the
   one-time migrateEmail() step (prompted right after their next login).
   Profile info (name, role, status) lives in the synced school_store document under
   `users/{uid}`, since Supabase Auth itself only knows the email + password.
===================================================================================== */
const EMAIL_DOMAIN = '@ecole-ms.local';
const PRIVILEGED_ROLES = [
  'Developer', 'Super Administrator', 'Administrator', 'Head Teacher',
  'Accountant', 'Bursar', 'Finance Officer', 'Auditor',
  'Procurement Officer', 'Store Manager', 'HR', 'Secretary', 'Senior Secretary', 'Head Secretary'
];

function _usernameToEmail(username) {
  return username.trim().toLowerCase().replace(/\s+/g, '') + EMAIL_DOMAIN;
}
function _usernameKey(username) {
  return (username || '').trim().toLowerCase().replace(/\s+/g, '');
}
function _nrcKey(nrc) {
  return (nrc || '').trim().toLowerCase().replace(/[\s-]/g, '');
}
function _validateUsername(username) {
  if (!username || username.trim().length < 3) return 'Username must be at least 3 characters.';
  if (!/^[a-zA-Z0-9._-]+$/.test(username.trim())) return 'Username can only contain letters, numbers, dots, dashes and underscores (no spaces).';
  return null;
}
function _validateEmail(email) {
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Please enter a valid email address.';
  return null;
}
function _validatePassword(pw) {
  if (!pw || pw.length < 6) return 'Password must be at least 6 characters.';
  return null;
}
function _isAccountManager() {
  return !!(typeof App !== 'undefined' && App.session && ['Developer','Super Administrator','Administrator'].includes(App.session.role));
}
function _isDeveloperSession() {
  return !!(typeof App !== 'undefined' && App.session && App.session.role==='Developer');
}

const Auth = {
  /** Registers a new account. Returns { ok, profile } or { ok:false, error }. */
  async register({ name, username, email, password, confirmPassword, role, dob, nrc }) {
    name = (name || '').trim();
    username = (username || '').trim();
    email = (email || '').trim();
    dob = (dob || '').trim();
    nrc = (nrc || '').trim();
    if (!name) return { ok: false, error: 'Please enter your full name.' };
    const uErr = _validateUsername(username); if (uErr) return { ok: false, error: uErr };
    const eErr = _validateEmail(email); if (eErr) return { ok: false, error: eErr };
    const pErr = _validatePassword(password); if (pErr) return { ok: false, error: pErr };
    if (password !== confirmPassword) return { ok: false, error: 'Passwords do not match.' };
    if (!role) return { ok: false, error: 'Please choose a role.' };
    if (!dob) return { ok: false, error: 'Please enter your date of birth.' };
    if (!nrc) return { ok: false, error: 'Please enter your NRC number.' };

    const usernameKey = _usernameKey(username);
    const nrcKey = _nrcKey(nrc);

    // Check uniqueness before creating the Supabase Auth account. If the public lookup
    // indexes cannot be reached, allow the account to be created but mark it for manual
    // review; a confirmed duplicate is still rejected immediately.
    let availabilityVerified = true;
    try {
      const existingUsername = await firebase.firestore().collection('username_index').doc(usernameKey).get();
      if (existingUsername.exists) return { ok: false, error: 'That username is already taken. Please choose a different one.' };
      const existingNrc = await firebase.firestore().collection('nrc_index').doc(nrcKey).get();
      if (existingNrc.exists) return { ok: false, error: 'An account already exists for this NRC number. If this is you, use "Forgot your password?" instead of registering again.' };
    } catch (err) {
      availabilityVerified = false;
      console.warn('[Auth] username/NRC availability could not be verified; registration will require manual review:', err.message);
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name, username, requestedRole: role, dob, nrc } }
    });
    if (error) {
      if (error.code === 'user_already_exists') return { ok: false, error: 'That email address is already registered to an account.' };
      if (error.code === 'signup_disabled' || error.code === 'email_provider_disabled') return { ok: false, error: 'Email sign-up is not enabled for this Supabase project.' };
      return { ok: false, error: error.message || 'Registration failed.' };
    }
    // With email confirmation on, a repeat email returns a user with no identities.
    if (data.user && data.user.identities && !data.user.identities.length) return { ok: false, error: 'That email address is already registered to an account.' };
    if (!data.session) return { ok: false, error: 'Account created. Open the confirmation link sent to your email, then log in with that email address.' };
    const user = data.user;

    // A returning person (restored records, same confirmed email) gets their old role, not a new profile.
    if ((await supabase.rpc('claim_profile')).data) { DB.store = null; return Auth.openProfile(user, username); }

    // First-ever account on the whole system is auto-promoted to Administrator, since
    // otherwise nobody would exist to approve anyone else. Every later registration for
    // a privileged role (Administrator, Head Teacher, Super Administrator, Developer)
    // starts as "Pending Approval" with a safe default role until an existing
    // Administrator approves the requested role from Settings → User Accounts.
    const users = await DB.get('users', {});
    // Never auto-promote: school data that cannot be read looks the same as an empty system.
    const isFirstEver = false;
    const verificationPending = !isFirstEver && !availabilityVerified;
    const needsApproval = !isFirstEver && (PRIVILEGED_ROLES.includes(role) || verificationPending);
    const profile = {
      uid: user.id,
      username: username,
      name: name,
      email: email,
      role: 'Guest',
      requestedRole: role,
      status: 'Pending Approval',
      verificationPending,
      dob: dob,
      nrc: nrc,
      createdAt: Date.now()
    };
    users[user.id] = profile;
    await DB.set('users', users);
    if(profile.role==='Teacher' && profile.status==='Active'){
      try { await syncTeacherAccountsToRoster({uid:profile.uid,force:true}); }
      catch(e) { console.warn('[Auth] teacher account could not be added to the teacher roster yet:', e.message); }
    }

    // Write the two public lookup records now that we're signed in as this exact uid
    // (the row-level security policy requires the same user id). If either write fails, the
    // account still works for login (its Auth email is real either way) — it just won't
    // resolve by username or be caught by the NRC-dedup check until this runs again.
    try {
      await firebase.firestore().collection('username_index').doc(usernameKey).set({ uid: user.id, email });
      await firebase.firestore().collection('nrc_index').doc(nrcKey).set({ uid: user.id });
    } catch (e) { console.error('[Auth] index write failed:', e.message); }

    logAction(`${name} registered (${isFirstEver ? 'first account, auto-promoted to Administrator' : (needsApproval ? 'requested ' + role + ', pending approval' : role)})`);
    return { ok: true, profile, isFirstEver, needsApproval, verificationPending };
  },

  /** Logs in with username + password. Returns { ok, profile } or { ok:false, error }. */
  // Shared by password login, Google sign-in and restored sessions: load (or create) the profile that sets the role.
  async openProfile(user, username) {
    const meta = user.user_metadata || {};
    const viaGoogle = !!(user.app_metadata && user.app_metadata.provider === 'google');
    username = username || meta.username || (user.email || '').split('@')[0];
    // Skip the second download when this user's data is already in memory.
    if (!(DB.store && DB.storeOwner === user.id) && !(await FB.pull()) && FB.pullFailed) {
      await supabase.auth.signOut();
      return { ok: false, error: 'Your password is correct, but the school data could not be read. Check that both SQL files in supabase/migrations have been run.' };
    }
    const claimed = await supabase.rpc('claim_profile');
    if (claimed.data) DB.store = null;
    const users = await DB.get('users', {});
    let profile = users[user.id];
    if (!profile) {
      // First login after email confirmation, or a missing profile: start with safe access.
      const needsApproval = PRIVILEGED_ROLES.includes(meta.requestedRole);
      profile = { uid: user.id, username: meta.username || username, name: meta.name || meta.full_name || username, email: user.email,
        role: 'Guest', requestedRole: meta.requestedRole || 'Teacher',
        status: 'Pending Approval', dob: meta.dob || '', nrc: meta.nrc || '', createdAt: Date.now() };
      users[user.id] = profile;
      await DB.set('users', users);
    }
    if (profile.email && profile.username) {
      try { await firebase.firestore().collection('username_index').doc(_usernameKey(profile.username)).set({ uid: user.id, email: user.email }); }
      catch (e) { console.warn('[Auth] username index not written:', e.message); }
    }
    if (profile.status === 'Suspended') {
      await supabase.auth.signOut();
      return { ok: false, error: 'This account has been suspended. Contact an Administrator.' };
    }
    if(profile.role==='Teacher' && profile.status==='Active'){
      try { await syncTeacherAccountsToRoster({uid:profile.uid}); }
      catch(e) { console.warn('[Auth] teacher account could not be synced to the teacher roster yet:', e.message); }
    }
    logAction(`${profile.name} logged in`);
    return { ok: true, profile, needsEmailMigration: !profile.email };
  },

  async loginWithGoogle() {
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
    return error ? { ok: false, error: error.message } : { ok: true };
  },

  async login({ username, password }) {
    username = (username || '').trim();
    if (!username || !password) return { ok: false, error: 'Please enter both username and password.' };

    // Resolve the real Supabase Auth email for this username. Accounts created after
    // the real-email migration have a username_index record; older accounts that
    // haven't gone through it yet fall back to the original fake @ecole-ms.local email.
    const typedEmail = username.includes('@');
    let email = typedEmail ? username : _usernameToEmail(username);
    try {
      const idx = typedEmail ? { exists: false } : await firebase.firestore().collection('username_index').doc(_usernameKey(username)).get();
      if (idx.exists && idx.data().email) email = idx.data().email;
    } catch (e) { /* fall back silently to the synthetic email below */ }

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.code === 'invalid_credentials') return { ok: false, error: 'Incorrect username or password.' };
      if (error.code === 'email_not_confirmed') return { ok: false, error: 'Please confirm your email address first.' };
      if (error.status === 429) return { ok: false, error: 'Too many attempts — please wait a moment and try again.' };
      return { ok: false, error: error.message || 'Login failed.' };
    }
    return Auth.openProfile(data.user, username);
  },

  async logout() {
    try { await supabase.auth.signOut(); } catch (e) {}
  },

  /** Approves a pending account, granting their requested role. Admin-only action. */
  async approve(uid) {
    if(!_isAccountManager()) return;
    const users = await DB.get('users', {});
    const u = users[uid];
    if (!u) return;
    if(uid === App.session.uid || (u.role==='Developer' && !_isDeveloperSession()) || (u.requestedRole==='Developer' && !_isDeveloperSession())) return;
    u.role = u.requestedRole || (u.role === 'Guest' ? 'Teacher' : u.role);
    u.requestedRole = null;
    u.status = 'Active';
    u.verificationPending = false;
    await DB.set('users', users);
    if(u.role==='Teacher'){
      try { await syncTeacherAccountsToRoster({uid:u.uid,force:true}); }
      catch(e) { console.warn('[Auth] approved teacher could not be added to the teacher roster yet:', e.message); }
    }
    logAction(`Approved ${u.name} as ${u.role}`);
  },

  /** Rejects a pending role request, keeping the account active at its safe default role. */
  async reject(uid) {
    if(!_isAccountManager()) return;
    const users = await DB.get('users', {});
    const u = users[uid];
    if (!u) return;
    if(uid === App.session.uid || (u.role==='Developer' && !_isDeveloperSession()) || (u.requestedRole==='Developer' && !_isDeveloperSession())) return;
    u.requestedRole = null;
    u.status = 'Active';
    await DB.set('users', users);
    logAction(`Declined role request from ${u.name} — kept as ${u.role}`);
  },

  async changeRole(uid, newRole) {
    if(!_isAccountManager()) return;
    const users = await DB.get('users', {});
    const u = users[uid];
    if (!u) return;
    if(uid === App.session.uid || (u.role==='Developer' && !_isDeveloperSession()) || (newRole==='Developer' && !_isDeveloperSession())) return;
    u.role = newRole;
    await DB.set('users', users);
    if(newRole==='Teacher'){
      try { await syncTeacherAccountsToRoster({uid,force:true}); }
      catch(e) { console.warn('[Auth] teacher account could not be added to the teacher roster yet:', e.message); }
    }
    logAction(`Changed ${u.name}'s role to ${newRole}`);
  },

  async setStatus(uid, status) {
    if(!_isAccountManager()) return;
    const users = await DB.get('users', {});
    const u = users[uid];
    if (!u) return;
    if(u.role==='Developer' && !_isDeveloperSession()) return;
    u.status = status;
    await DB.set('users', users);
    logAction(`Set ${u.name}'s account to ${status}`);
  },

  /* ===================================================================================
     SELF-SERVICE RESET — accounts registered with a real email (or migrated to one, see
     migrateEmail below) can get Supabase's own password reset link sent straight to
     their inbox, entirely free and with no Cloud Function involved: Supabase's own
     servers generate and send it. The username is resolved to a real email via
     username_index first; if that lookup comes up empty (an old account that hasn't
     been migrated yet, or an unrecognised username), nothing is sent — but the message
     stays the same either way so a login screen can't be used to test which usernames
     exist.
  =================================================================================== */
  async sendNativePasswordReset({ username }) {
    username = (username || '').trim();
    if (!username) return { ok: false, error: 'Please enter your username.' };
    try {
      const idx = await firebase.firestore().collection('username_index').doc(_usernameKey(username)).get();
      if (idx.exists && idx.data().email) {
        await supabase.auth.resetPasswordForEmail(idx.data().email, { redirectTo: location.origin + location.pathname });
      }
    } catch (err) {
      console.error('[Auth] sendNativePasswordReset failed:', err.message);
    }
    return { ok: true };
  },

  /** One-time step for accounts created before the real-email migration: attaches a
      real email to the account (so login-by-username keeps working, but the account can
      now also receive native password-reset links) and backfills username_index. Must
      be called while the person is signed in as themselves. */
  async migrateEmail({ newEmail }) {
    newEmail = (newEmail || '').trim();
    const eErr = _validateEmail(newEmail); if (eErr) return { ok: false, error: eErr };
    const { data: current } = await supabase.auth.getUser();
    const user = current && current.user;
    if (!user) return { ok: false, error: 'You must be signed in.' };
    const { error } = await supabase.auth.updateUser({ email: newEmail });
    if (error) {
      if (error.code === 'email_exists') return { ok: false, error: 'That email address is already registered to a different account.' };
      return { ok: false, error: error.message || 'Could not update email.' };
    }
    const users = await DB.get('users', {});
    const u = users[user.id];
    if (u) { u.email = newEmail; await DB.set('users', users); }
    try {
      await firebase.firestore().collection('username_index').doc(_usernameKey(u ? u.username : '')).set({ uid: user.id, email: newEmail });
      if (u && u.nrc) await firebase.firestore().collection('nrc_index').doc(_nrcKey(u.nrc)).set({ uid: user.id });
    } catch (e) { console.error('[Auth] migrateEmail index write failed:', e.message); }
    logAction(`${u ? u.name : 'A user'} added a recovery email`);
    return { ok: true };
  },

  /* ===================================================================================
     FORGOT PASSWORD (manual fallback) — for accounts with no real email on file yet
     (not migrated), or if email delivery isn't reaching someone. Submits a request into
     its own Supabase collection (see firestore.rules — allowed while signed out,
     one-way, can't be read back) that an Administrator, Super Administrator, or
     Developer sees and actions from Settings → User Accounts, checking the entered
     DOB/NRC against what's on file before setting a new password directly.
  =================================================================================== */
  async submitPasswordResetRequest({ username, dob, nrc, note }) {
    username = (username || '').trim();
    if (!username) return { ok: false, error: 'Please enter your username.' };
    try {
      await firebase.firestore().collection('password_reset_requests').add({
        username,
        dob: (dob || '').trim().slice(0, 20),
        nrc: (nrc || '').trim().slice(0, 30),
        note: (note || '').trim().slice(0, 300),
        status: 'Pending',
        requestedAt: Date.now()
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message || 'Could not send request — please try again.' };
    }
  },

  /** Admin-only: list password reset requests (default: pending only). */
  async listPasswordResetRequests() {
    try {
      const snap = await firebase.firestore().collection('password_reset_requests')
        .where('status', '==', 'Pending').get();
      return snap.docs.map(d => Object.assign({ id: d.id }, d.data()))
        .sort((a, b) => (b.requestedAt || 0) - (a.requestedAt || 0));
    } catch (err) {
      console.error('[Auth] listPasswordResetRequests failed:', err.message);
      return [];
    }
  },

  async dismissPasswordResetRequest(requestId) {
    try { await firebase.firestore().collection('password_reset_requests').doc(requestId).update({ status: 'Dismissed' }); }
    catch (err) { console.error('[Auth] dismissPasswordResetRequest failed:', err.message); }
  },

  /* ===================================================================================
     ADMIN SET PASSWORD — changing another user's password requires a trusted server.
     Optional Cloud Functions stay disabled by default in this Spark-compatible build.
     If a reviewed function is later configured and explicitly enabled, this calls it;
     otherwise the native email reset flow or the emergency service-account script is
     the available recovery path.
  =================================================================================== */
  async adminSetPassword(uid, newPassword, requestId) {
    if(!_isAccountManager()) return { ok: false, error: 'This action is restricted to account managers.' };
    const pErr = _validatePassword(newPassword); if (pErr) return { ok: false, error: pErr };
    const userProfiles = await DB.get('users', {});
    if(userProfiles[uid] && userProfiles[uid].role==='Developer' && !_isDeveloperSession()) return { ok: false, error: 'Developer accounts are independent and protected.' };
    if (!window.FB || !window.FB.functions) {
      return { ok: false, error: 'Optional Cloud Functions are disabled in this build. Use the native email reset flow, or run scripts/emergency-reset-password.js with a service account for an emergency reset.' };
    }
    const caps = window.FB.detectCapabilities ? await window.FB.detectCapabilities() : null;
    if (caps && !caps.adminPasswordReset) {
      return { ok: false, error: 'This deployment has no enabled admin password reset function. Use the native email reset flow, or scripts/emergency-reset-password.js for emergency resets.' };
    }
    try {
      const call = window.FB.functions.httpsCallable('adminResetPassword');
      const res = await call({ uid, newPassword });
      if (!res.data || !res.data.ok) return { ok: false, error: (res.data && res.data.error) || 'Failed to change password.' };
    } catch (err) {
      return { ok: false, error: err.message || 'Failed to change password.' };
    }
    if (requestId) await Auth.dismissPasswordResetRequest(requestId);
    const u = userProfiles[uid];
    logAction(`Set a new password for ${u ? u.name : uid}`);
    return { ok: true };
  }
};
