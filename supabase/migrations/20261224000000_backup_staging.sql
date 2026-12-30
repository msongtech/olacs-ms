-- Import staging for legacy school backups. The full source document is retained
-- so fields without a final application mapping are not lost.
create schema if not exists ecole_import;

create table if not exists ecole_import.snapshots (
  sha256 text primary key,
  school_name text not null,
  source_data jsonb not null,
  imported_at timestamptz not null default now()
);

create table if not exists ecole_import.student_entries (
  snapshot_sha256 text not null references ecole_import.snapshots(sha256),
  term_key text not null,
  class_key text not null,
  row_index integer not null,
  source_id text,
  source_data jsonb not null,
  primary key (snapshot_sha256, term_key, class_key, row_index)
);

create table if not exists ecole_import.staff_entries (
  snapshot_sha256 text not null references ecole_import.snapshots(sha256),
  row_index integer not null,
  source_data jsonb not null,
  primary key (snapshot_sha256, row_index)
);
