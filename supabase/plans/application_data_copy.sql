-- Draft only. Do not apply until the current source data has been reconciled
-- and the application's integration has been completed.
create schema if not exists ecole_app;

create table if not exists ecole_app.entries (
  entry_key text primary key,
  entry_value jsonb not null,
  revision bigint not null default 1 check (revision > 0)
);

do $$
begin
  if not exists (
    select 1 from ecole_import.snapshots
    where sha256 = '23e804a231e27c421095e06d1c3b9835c24b08e0b8a7dc6840197a7a1163726b'
  ) then
    raise exception 'Expected Handmaid Sisters backup snapshot was not found';
  end if;
end;
$$;

insert into ecole_app.entries (entry_key, entry_value)
select entry_key, entry_value
from ecole_import.application_entries
where snapshot_sha256 = '23e804a231e27c421095e06d1c3b9835c24b08e0b8a7dc6840197a7a1163726b'
on conflict (entry_key) do nothing;
