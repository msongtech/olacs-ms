/* Replaces the SDK namespace with the app's client, so calls read supabase.auth.* */
window.supabase = window.supabase.createClient(projectUrl, publishableKey);
