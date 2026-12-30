import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { supabaseConfig } from './config';

// Service-role client. Never import this from a client component.
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  return createClient(supabaseConfig.url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// Returns the caller's profile if their token belongs to an active account manager.
export async function getAccountManager(admin, request) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) return null;
  const { data: me } = await admin
    .from('app_users').select('role,status').eq('uid', user.id).maybeSingle();
  const managers = ['Developer', 'Super Administrator', 'Administrator'];
  return me && me.status === 'Active' && managers.includes(me.role) ? me : null;
}
