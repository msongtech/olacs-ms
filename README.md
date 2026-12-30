# École Songwe School Management System (Next.js App Router)

## Layout

    app/                     layout, page and API routes
      api/health             Render health check
      api/capabilities       tells the screens whether admin password reset is available
      api/admin/reset-password
    components/              React version of the old index.html (splash, login, shell, overlays)
      runtime/LegacyRuntime  loads the screen scripts after React has rendered
    lib/                     Supabase config, server client, script load order
    public/services, modules JavaScript not yet converted (same file names)
    styles/                  your CSS
    supabase/, tests/, tools/ as before

## What runs where

- The page shell is rendered by React server components.
- Admin password reset and the capability check are Next.js API routes.
- School data is still read and written **in the browser** with the signed-in user's session,
  so your row-level security rules and realtime updates work as before. Moving those reads to
  server components means moving sign-in to cookies (`@supabase/ssr`) and rewriting each screen
  to take server data.
- These screens are React components in `components/screens`: Dashboard, Teachers, Subjects, Classes,
  Class Rankings, Parent Records, Academic Records, Performance Trends, Notifications, Subject
  Allocation, Teacher Allocation, Invigilation, Student History, Student Promotion.
  `lib/screens.js` plugs them into the existing router. They still use the shared helpers (`DB`,
  `App`, `computeStudent`), which remain in `public/services`.
- Still vanilla JavaScript in `public/modules`: Enrollment, Score Entry, Class Summary, Report Cards,
  Reports, Attendance, Pupil Attendance, Examinations, Timetable, Master Analysis, School
  Intelligence, Finance, Procurement, Inventory, Fixed Assets, Secretarial, Comms, Settings,
  Recovery, Live Server, Developer Backend.

## Install and run

Needs Node 22 or newer.

    npm install
    cp .env.example .env.local
    npm run dev          # http://localhost:3000

The packages are already listed in `package.json`. To recreate them in an empty project:

    npm install next@16.5.3 react@19.3.1 react-dom@19.3.1 @supabase/supabase-js@2.120.0 server-only

Chart.js, SheetJS, jsPDF, jsPDF-AutoTable, JSZip and the browser copy of supabase-js still load
from the same CDNs and versions as before (see `lib/legacy-scripts.js`).

Scripts: `dev` (`next dev`), `build` (`next build`),
`start` (`next start -H 0.0.0.0 -p ${PORT:-3000}`, which uses Render's port), `test`.
`test:sql` also needs `npm install -D @electric-sql/pglite`.

## Deploy on Render

1. Push this folder to a GitHub repository, with `package-lock.json`.
2. In Render: **New > Blueprint** and pick the repository. `render.yaml` sets the commands.
   Or **New > Web Service** with:
   - Runtime: Node
   - Build command: `npm ci && npm run build`
   - Start command: `npm start`
   - Health check path: `/api/health`
3. Environment variables:

   | Name | Value |
   | --- | --- |
   | `NODE_VERSION` | `22` |
   | `NEXT_PUBLIC_SUPABASE_URL` | your project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | your publishable key |
   | `SUPABASE_SERVICE_ROLE_KEY` | optional, secret, from Supabase API settings |

   The `NEXT_PUBLIC_` values are read at build time, so redeploy after changing them.
   Without the service role key, admin password reset stays off.
4. In Supabase, **Authentication > URL Configuration**: add `https://YOUR-SERVICE.onrender.com/**`
   to the redirect URLs. Without this, Google sign-in and password reset links will not return to the
   new site. Change the Site URL once you switch over.
5. Test on the Render address before retiring Firebase Hosting.

Render's free plan sleeps when idle, so the first visit afterwards is slow. Use a paid instance for
daily school use.

## Changes from the old project

- `services/supabase-school-repository.js` moved to `lib/supabase/school-repository.js` (no screen used it).
- `supabase-project.js` now accepts the environment values, with your current ones as fallback.
- `supabase-backend.js` sends the capability check and password reset to the API routes.
- `splash.js` hides the splash instead of removing it, because React owns that element.
- Dropped: `p.py` (a one-off patch script), empty CSS files, `supabase/.temp/`, and the tag for
  `services/firebase-config.js`, which was not in the project.

## Adding or renaming a script

Update `lib/legacy-scripts.js`. Order matters because the scripts share global variables.
