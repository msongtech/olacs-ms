-- Faster access rules: work out the user's classes once per query, not once per row.
create or replace function public.my_classes() returns text[] language sql stable security definer set search_path='' as $$
  select coalesce(array_agg(c.class_key), '{}') from (select distinct class_key from public.students) c where public.my_class(c.class_key) $$;
do $$ declare t text; begin
  foreach t in array array['students','scores','attendance'] loop
    execute format('drop policy if exists view_class on public.%I', t);
    execute format('drop policy if exists edit_class on public.%I', t);
    execute format('create policy view_class on public.%I for select to authenticated using ((select public.sees_all()) or class_key = any((select public.my_classes())::text[]))', t);
    execute format('create policy edit_class on public.%I for all to authenticated using ((select public.is_manager()) or class_key = any((select public.my_classes())::text[])) with check ((select public.is_manager()) or public.my_class(class_key))', t);
  end loop; end $$;

-- Searchable views over the saved data. Safe to run again. Row level security still applies.
create or replace view public.v_records with (security_invoker = true) as
select split_part(m.key, ':', 1) as module, m.key as record_key, i.n as item_no, i.record
from public.app_settings m
cross join lateral jsonb_array_elements(
  case when jsonb_typeof(m.value) = 'array' then m.value else jsonb_build_array(m.value) end) with ordinality i(record, n);

create or replace view public.v_enrolment with (security_invoker = true) as
select term_id, class_key, section, adm_no, name, gender,
  data->>'dob' as date_of_birth, data->>'guardianName' as guardian_name, data->>'guardianPhone' as guardian_phone,
  data->>'guardianAddress' as guardian_address, data->>'nationality' as nationality, data->>'placeOfBirth' as place_of_birth,
  data->>'countryOfBirth' as country_of_birth, data->>'homeLanguage' as home_language, data->>'nrc' as nrc,
  data->>'joinedDate' as joined_date, data->>'previousAdmNo' as previous_adm_no
from public.students;

grant select on public.v_records, public.v_enrolment to authenticated;

-- Creates Mid-Term (CAT1) and End of Term (CAT2) exams for each class that has pupils. Safe to run again.
with term as (select value->>'currentTermId' as id from public.app_settings where key='db:meta'),
have as (select coalesce((select value from public.app_settings where key='examinations'), '[]'::jsonb) as list),
new as (
  select jsonb_build_object('id', 'exam_'||replace(c.class_key,' ','_')||'_'||x.slot||'_'||term.id, 'name', x.type, 'type', x.type,
    'termId', term.id, 'classKey', c.class_key, 'status', 'Active', 'createdAt', (extract(epoch from now())*1000)::bigint) as exam
  from term, have, (select distinct class_key, term_id from public.students) c, (values ('Mid-Term','cat1'),('End of Term','cat2')) x(type,slot)
  where c.term_id = term.id and not exists (select 1 from jsonb_array_elements(have.list) e
    where e->>'termId'=term.id and e->>'classKey'=c.class_key and e->>'type'=x.type))
insert into public.app_settings(key, value)
select 'examinations', have.list || coalesce((select jsonb_agg(exam) from new), '[]'::jsonb) from have
on conflict (key) do update set value=excluded.value;

select jsonb_array_length(value) as exams from public.app_settings where key='examinations';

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

-- New accounts are view-only Guests until a Developer, Super Administrator or Administrator approves them.
create or replace function public.is_active() returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.app_users where uid=auth.uid()::text and status='Active' and role<>'Guest') $$;
create or replace function public.guard_users() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or public.is_manager() or current_setting('app.claim', true)='1' then return new; end if;
  if tg_op='UPDATE' then new.role := old.role; new.status := old.status;
  else new.role := 'Guest'; new.status := 'Pending Approval'; end if;
  return new;
end $$;
update public.app_users set role='Guest' where status='Pending Approval';
drop policy if exists read_own on public.app_users;
create policy read_own on public.app_users for select to authenticated using (uid=auth.uid()::text);
drop policy if exists edit_self on public.app_users;
create policy edit_self on public.app_users for update to authenticated using (uid=auth.uid()::text) with check (uid=auth.uid()::text);
drop policy if exists guest_settings on public.app_settings;
create policy guest_settings on public.app_settings for select to authenticated using (key in ('settings','db:meta','classSubjects'));
drop policy if exists add_own_teacher on public.teachers;
create policy add_own_teacher on public.teachers for insert to authenticated with check (user_uid=auth.uid()::text and public.is_active());
