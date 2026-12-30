import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const reply = (body: unknown) => new Response(JSON.stringify(body), { headers: { ...cors, 'Content-Type': 'application/json' } });
const MANAGERS = ['Developer', 'Super Administrator', 'Administrator'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) return reply({ ok: false, error: 'Sign in required.' });
  const { data: rows } = await admin.from('app_users').select('uid,role,status');
  const users = Object.fromEntries((rows || []).map((u) => [u.uid, u]));
  const me = users[user.id];
  if (!me || me.status !== 'Active' || !MANAGERS.includes(me.role)) return reply({ ok: false, error: 'Restricted to account managers.' });
  const { uid, newPassword } = await req.json();
  if (users[uid]?.role === 'Developer' && me.role !== 'Developer') return reply({ ok: false, error: 'Developer accounts are protected.' });
  if (!newPassword || newPassword.length < 6) return reply({ ok: false, error: 'Password must be at least 6 characters.' });
  const { error } = await admin.auth.admin.updateUserById(uid, { password: newPassword });
  return reply(error ? { ok: false, error: error.message } : { ok: true });
});
