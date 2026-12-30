# Handmaid Sisters backup staging

The Supabase project name is ecole-ms. The school name is read from the backup.
The staging migration stores the complete JSON document and separately indexes
student and teacher entries. Other data, including attendance, profiles, scores,
settings and logs, remains in the snapshot until the application schema is mapped.
This staging schema does not yet serve the school management screens.

## Local preparation

From the repository root, run the dry run with your backup path:

```powershell
python scripts/prepare-school-import.py "C:\Users\YOUR_USER\Downloads\backup.json"
```

To generate an import, choose a new file outside the repository:

```powershell
python scripts/prepare-school-import.py "C:\Users\YOUR_USER\Downloads\backup.json" --output "C:\Users\YOUR_USER\Downloads\school-staging.sql"
```

The generated SQL contains confidential school records. Keep it with the backup,
outside the website folder and source control. The script refuses to overwrite
an existing output file. The original backup is never modified.

## Apply from the linked terminal

This project uses the npm-installed CLI. Preview the remote migrations:

```powershell
npx supabase db push --remote=kfmvsjugtuyhbidhbijm --dry-run --skip-vault
```

Review the destination and pending migration list. Apply the staging migration
only after confirming the project and its existing migration history:

```powershell
npx supabase db push --remote=kfmvsjugtuyhbidhbijm --skip-vault
```

Generate the SQL outside the website folder using the instructions above.
With the actual output path substituted, run the import and normalization:

```powershell
npx supabase db query --remote=kfmvsjugtuyhbidhbijm --file "C:\Users\YOUR_USER\Downloads\school-staging.sql"
npx supabase db query --remote=kfmvsjugtuyhbidhbijm --file "supabase/normalize-import.sql"
```

Review each prompt and target. The import runs in one transaction. Repeating the
same backup uses its SHA-256 fingerprint to avoid duplicating staging entries.
Normalization populates terms, classes, students and scores in the staging schema.
Check the staged counts against the dry-run output. Keep the original backup.
Mapping staged records into the live application tables and migrating login
accounts are separate steps.

