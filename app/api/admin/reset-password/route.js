import { createAdminClient, getAccountManager } from '../../../../lib/supabase/server';

export const dynamic = 'force-dynamic';

// The screen expects { ok, error } in the body, as the Edge Function returned.
const reply = (ok, error) => Response.json(error ? { ok, error } : { ok });

export async function POST(request) {
  const admin = createAdminClient();
  if (!admin) return reply(false, 'Password reset is not configured on the server.');

  const me = await getAccountManager(admin, request);
  if (!me) return reply(false, 'Restricted to account managers.');

  const { uid, newPassword } = await request.json().catch(() => ({}));
  if (typeof uid !== 'string' || !uid) return reply(false, 'No account selected.');
  if (typeof newPassword !== 'string' || newPassword.length < 6) {
    return reply(false, 'Password must be at least 6 characters.');
  }

  const { data: target, error: lookupError } = await admin
    .from('app_users').select('role').eq('uid', uid).maybeSingle();
  if (lookupError) return reply(false, 'Could not check that account. Try again.');
  if (target?.role === 'Developer' && me.role !== 'Developer') {
    return reply(false, 'Developer accounts are protected.');
  }

  const { error } = await admin.auth.admin.updateUserById(uid, { password: newPassword });
  return reply(!error, error?.message);
}
