# Going live
1. SQL editor: run `supabase/migrations/20261225000000_app_tables.sql` once, then `supabase/migrations/20261226000000_upload_id_check.sql`.
2. Authentication: keep "Confirm email" ON; set the Site URL to `https://olacs-ms.web.app` and add `https://olacs-ms.web.app/**` to the redirect URLs
   (also add your `firebaseapp.com` or custom domain if staff use it).
3. Deploy the password function: `supabase functions deploy adminResetPassword --project-ref kfmvsjugtuyhbidhbijm`
4. Publish the app to Firebase Hosting, from this folder:

       firebase deploy --only hosting --project olacs-ms

5. Register your own account (real email), then make it Administrator in the SQL editor:

       update public.app_users set role='Administrator', status='Active' where email='YOUR_EMAIL';

6. Settings > Backup & Restore: restore your backup, then log out and in.
   Staff who register with the same email as in the backup get their old role and links back.

## Changing tables
Edit rows in the Supabase Table Editor; open apps pick the change up.
To change structure, add a new migration (never edit one already run):

    supabase migration new add_something
    # write the SQL in the new file, then paste it into the SQL editor or use `supabase db push`

The app ignores new columns until `services/table-sync.js` maps them.

## Sign-in
- Old Firebase passwords do not carry over. Each person registers again (same email) or is invited in Authentication > Users.
- Google: create a Web OAuth client in Google Cloud with redirect URI
  `https://kfmvsjugtuyhbidhbijm.supabase.co/auth/v1/callback`, then enable Google under Authentication > Providers.
  New Google users who do not match a restored account start as Pending Approval.
