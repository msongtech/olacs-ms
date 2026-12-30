-- Restore deleted pupils, restore backups, and private file storage. Safe to run again.
create or replace function public.archive_pupil() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.deleted_students(deleted_by, reason, pupil, scores, attendance) values (auth.uid()::text, old.data->>'deleteReason', to_jsonb(old),
    (select jsonb_agg(to_jsonb(s)) from public.scores s where (s.term_id,s.class_key,s.row_key)=(old.term_id,old.class_key,old.row_key)),
    (select jsonb_agg(to_jsonb(a)) from public.attendance a where (a.term_id,a.class_key,a.row_key)=(old.term_id,old.class_key,old.row_key)));
  return old;
end $$;

create or replace function public.restore_pupil(archive_id bigint) returns void language plpgsql security definer set search_path='' as $$
declare d public.deleted_students; s public.students;
begin
  if not public.is_manager() then raise exception 'Only administrators can restore pupils.'; end if;
  select * into d from public.deleted_students where id=archive_id for update;
  if not found then raise exception 'That record was already restored.'; end if;
  s := jsonb_populate_record(null::public.students, d.pupil);
  s.data := s.data - 'deleteReason';
  insert into public.students select s.*;
  insert into public.scores select * from jsonb_populate_recordset(null::public.scores, coalesce(d.scores,'[]')) on conflict do nothing;
  insert into public.attendance select * from jsonb_populate_recordset(null::public.attendance, coalesce(d.attendance,'[]')) on conflict do nothing;
  delete from public.deleted_students where id=archive_id;
end $$;

create or replace function public.restore_archive(rows jsonb) returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.is_manager() then raise exception 'Only administrators can restore backups.'; end if;
  insert into public.deleted_students overriding system value select * from jsonb_populate_recordset(null::public.deleted_students, rows) on conflict (id) do nothing;
  perform setval(pg_get_serial_sequence('public.deleted_students','id'), greatest((select max(id) from public.deleted_students),1));
end $$;
revoke execute on function public.restore_pupil(bigint), public.restore_archive(jsonb) from public, anon;
grant execute on function public.restore_pupil(bigint), public.restore_archive(jsonb) to authenticated;

insert into storage.buckets(id, name, public) values ('school-files','school-files',false) on conflict (id) do nothing;
drop policy if exists school_files_admin on storage.objects;
create policy school_files_admin on storage.objects for all to authenticated
  using (bucket_id='school-files' and public.is_manager()) with check (bucket_id='school-files' and public.is_manager());
