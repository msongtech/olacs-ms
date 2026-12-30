# Ecole-MS v2 integration status

## Verified on ecole-ms

The configured project marker returned HTTP 200. A read-only database query
confirmed PostgreSQL 17.12 and the staging counts. The separate
`ecole_school` schema was created and the Handmaid Sisters snapshot copied
into it.

| Record | Staged | Mapped |
| --- | ---: | ---: |
| Enrollment rows | 559 | 559 |
| Teachers | 16 | 16 |
| Scores | 6,601 | 6,601 |

The mapping contains 21 subjects and 300 log rows. Seven score values are
nonnumeric and remain available in their original form. The identity rule
left 177 enrollment rows without a safe admission-number match.

All 13 source attendance groups were empty. The snapshot had no finance,
payroll, inventory, report or teacher-allocation sections to copy. Those
tables therefore have no imported records.

The installed enrollment, teacher, score and attendance operations passed a
synthetic write/update test inside a transaction on the live database. The
transaction rolled back, and a follow-up query confirmed the original counts
and no smoke-test student remained.

## Local components

- `plans/operational-school-mapping.sql` creates and copies the relational model.
- `plans/school-record-operations.sql` defines the four record operations.
- `plans/smoke-test-rollback.sql` tests writes in a rolled-back transaction.
- `plans/verify-operational-mapping.sql` returns reconciliation counts.
- `services/supabase-school-repository.js` provides a data adapter for a
  configured Supabase client.
- `tests/operational-mapping.test.mjs` and
  `tests/supabase-school-repository.test.cjs` passed locally.

The SQL was applied directly through the CLI. These plan files are outside
the automatic migration queue. Reapplying the copy assumes unchanged staging.

## Remaining integration

The school data API request returned HTTP 406. The relational repository is
not connected to the running screens. An authorized developer must complete
the account and database-access integration before the repository can be used
by the frontend. The existing Firebase application remains the default.

The older `school-data-bridge.js` and `supabase-data-store.js` target a
different legacy JSON table, `ecole_app.entries`. They do not read the new
relational tables. Migrate the screens to the relational repository and test
actual browser persistence after the API is available. Finance workflows,
reports, and live attendance need source data and further integration.

No frontend was deployed and the existing Firebase backend was not retired.
