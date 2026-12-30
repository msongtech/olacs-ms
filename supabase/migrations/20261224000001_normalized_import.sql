-- Relational staging for the legacy backup. These tables retain source keys.
create table if not exists ecole_import.terms (
  snapshot_sha256 text not null references ecole_import.snapshots(sha256),
  term_key text not null,
  name text,
  academic_year text,
  source_data jsonb not null default '{}'::jsonb,
  primary key (snapshot_sha256, term_key)
);

create table if not exists ecole_import.classes (
  snapshot_sha256 text not null,
  term_key text not null,
  class_key text not null,
  primary key (snapshot_sha256, term_key, class_key),
  foreign key (snapshot_sha256, term_key)
    references ecole_import.terms(snapshot_sha256, term_key)
);

create table if not exists ecole_import.students (
  snapshot_sha256 text not null,
  term_key text not null,
  class_key text not null,
  row_index integer not null,
  source_id text,
  name text,
  admission_number text,
  source_data jsonb not null,
  primary key (snapshot_sha256, term_key, class_key, row_index),
  foreign key (snapshot_sha256, term_key, class_key)
    references ecole_import.classes(snapshot_sha256, term_key, class_key)
);

create table if not exists ecole_import.scores (
  snapshot_sha256 text not null,
  term_key text not null,
  class_key text not null,
  row_index integer not null,
  subject_key text not null,
  assessment_key text not null,
  score_value jsonb,
  primary key (snapshot_sha256, term_key, class_key, row_index, subject_key, assessment_key),
  foreign key (snapshot_sha256, term_key, class_key, row_index)
    references ecole_import.students(snapshot_sha256, term_key, class_key, row_index)
);
