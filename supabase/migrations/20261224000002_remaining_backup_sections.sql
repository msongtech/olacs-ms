-- Additional relational staging for sections in the imported backup.
-- These profile records are application data, not login accounts.
create table if not exists ecole_import.school_settings (
  snapshot_sha256 text primary key references ecole_import.snapshots(sha256),
  source_data jsonb not null
);

create table if not exists ecole_import.profile_entries (
  snapshot_sha256 text not null references ecole_import.snapshots(sha256),
  source_key text not null,
  source_uid text,
  source_data jsonb not null,
  primary key (snapshot_sha256, source_key)
);

create table if not exists ecole_import.class_subject_entries (
  snapshot_sha256 text not null references ecole_import.snapshots(sha256),
  class_key text not null,
  position bigint not null,
  source_data jsonb not null,
  primary key (snapshot_sha256, class_key, position)
);

create table if not exists ecole_import.attendance_groups (
  snapshot_sha256 text not null references ecole_import.snapshots(sha256),
  term_key text not null,
  class_key text not null,
  source_data jsonb not null,
  primary key (snapshot_sha256, term_key, class_key)
);

-- Preserve legacy application keys for modules whose relational mapping is pending.
create table if not exists ecole_import.application_entries (
  snapshot_sha256 text not null references ecole_import.snapshots(sha256),
  entry_key text not null,
  entry_value jsonb not null,
  primary key (snapshot_sha256, entry_key)
);

insert into ecole_import.application_entries (snapshot_sha256, entry_key, entry_value)
select s.sha256, e.key, e.value
from ecole_import.snapshots s
cross join lateral jsonb_each(
  case when jsonb_typeof(s.source_data->'databaseEntries') = 'object'
    then s.source_data->'databaseEntries' else '{}'::jsonb end
) e
on conflict do nothing;

insert into ecole_import.application_entries (snapshot_sha256, entry_key, entry_value)
select s.sha256, case when e.key = 'meta' then 'db:meta' else e.key end, e.value
from ecole_import.snapshots s
cross join lateral jsonb_each(s.source_data) e
where e.key not in ('students', 'attendance', 'examScores', 'databaseEntries', 'migrationExport')
on conflict do nothing;

insert into ecole_import.application_entries (snapshot_sha256, entry_key, entry_value)
select s.sha256, prefix.kind || ':' || t.key || ':' || c.key, c.value
from ecole_import.snapshots s
cross join (values ('students'), ('attendance')) prefix(kind)
cross join lateral jsonb_each(
  case when jsonb_typeof(s.source_data->prefix.kind) = 'object'
    then s.source_data->prefix.kind else '{}'::jsonb end
) t
cross join lateral jsonb_each(
  case when jsonb_typeof(t.value) = 'object' then t.value else '{}'::jsonb end
) c
on conflict do nothing;

insert into ecole_import.application_entries (snapshot_sha256, entry_key, entry_value)
select s.sha256, 'examScores:' || e.key, e.value
from ecole_import.snapshots s
cross join lateral jsonb_each(
  case when jsonb_typeof(s.source_data->'examScores') = 'object'
    then s.source_data->'examScores' else '{}'::jsonb end
) e
on conflict do nothing;

insert into ecole_import.school_settings (snapshot_sha256, source_data)
select sha256, source_data->'settings'
from ecole_import.snapshots
where jsonb_typeof(source_data->'settings') = 'object'
on conflict do nothing;

insert into ecole_import.profile_entries
  (snapshot_sha256, source_key, source_uid, source_data)
select s.sha256, p.key, p.value->>'uid', p.value
from ecole_import.snapshots s
cross join lateral jsonb_each(
  case when jsonb_typeof(s.source_data->'users') = 'object'
    then s.source_data->'users' else '{}'::jsonb end
) p
on conflict do nothing;

insert into ecole_import.class_subject_entries
  (snapshot_sha256, class_key, position, source_data)
select s.sha256, c.key, item.ordinality, item.value
from ecole_import.snapshots s
cross join lateral jsonb_each(
  case when jsonb_typeof(s.source_data->'classSubjects') = 'object'
    then s.source_data->'classSubjects' else '{}'::jsonb end
) c
cross join lateral jsonb_array_elements(
  case when jsonb_typeof(c.value) = 'array' then c.value else '[]'::jsonb end
) with ordinality item(value, ordinality)
on conflict do nothing;

insert into ecole_import.attendance_groups
  (snapshot_sha256, term_key, class_key, source_data)
select s.sha256, t.key, c.key, c.value
from ecole_import.snapshots s
cross join lateral jsonb_each(
  case when jsonb_typeof(s.source_data->'attendance') = 'object'
    then s.source_data->'attendance' else '{}'::jsonb end
) t
cross join lateral jsonb_each(
  case when jsonb_typeof(t.value) = 'object' then t.value else '{}'::jsonb end
) c
on conflict do nothing;
