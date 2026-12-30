-- Preserve legacy teacher/profile relationships without creating login accounts.
create table if not exists ecole_import.teacher_profile_links (
  snapshot_sha256 text not null,
  teacher_row_index integer not null,
  profile_source_key text not null,
  primary key (snapshot_sha256, teacher_row_index, profile_source_key),
  foreign key (snapshot_sha256, teacher_row_index)
    references ecole_import.staff_entries(snapshot_sha256, row_index),
  foreign key (snapshot_sha256, profile_source_key)
    references ecole_import.profile_entries(snapshot_sha256, source_key)
);

insert into ecole_import.teacher_profile_links
  (snapshot_sha256, teacher_row_index, profile_source_key)
select t.snapshot_sha256, t.row_index, p.source_key
from ecole_import.staff_entries t
join ecole_import.profile_entries p
  on p.snapshot_sha256 = t.snapshot_sha256
 and p.source_uid = t.source_data->>'userUid'
where nullif(t.source_data->>'userUid', '') is not null
on conflict do nothing;
