// Used by Render's health check. It reports on the web service only, so a Supabase
// outage does not make Render restart a healthy instance.
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ ok: true });
}
