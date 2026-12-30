create table if not exists public.docs (collection text not null, id text not null, data jsonb not null default '{}',
  updated_at timestamptz not null default now(), primary key (collection, id));
drop trigger if exists guard_users on public.docs;
do $$ declare p record; begin
  for p in select policyname from pg_policies where schemaname='public' and tablename='docs' loop
    execute format('drop policy %I on public.docs', p.policyname); end loop; end $$;

create table public.students (term_id text, class_key text, row_key text, ord int not null default 0,
  adm_no text, name text, gender text, section text, data jsonb not null default '{}', primary key (term_id, class_key, row_key));
create table public.scores (term_id text, class_key text, row_key text, subject text, assessment text, score numeric, other jsonb,
  primary key (term_id, class_key, row_key, subject, assessment),
  foreign key (term_id, class_key, row_key) references public.students on delete cascade);
create table public.attendance (term_id text, class_key text, day text, row_key text, status text not null default '', note text,
  primary key (term_id, class_key, day, row_key));
create table public.teachers (row_key text primary key, ord int not null default 0, name text, user_uid text, data jsonb not null default '{}');
create table public.app_users (uid text primary key, name text, username text, email text, role text, status text, data jsonb not null default '{}');
create table public.activity_log (row_key text primary key, ts text, actor text, msg text, data jsonb not null default '{}');
create table public.app_settings (key text primary key, value jsonb);

create or replace function public.is_manager() returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.app_users where uid=auth.uid()::text and status='Active' and role in ('Developer','Super Administrator','Administrator')) $$;
create or replace function public.is_active() returns boolean language sql stable security definer set search_path='' as
$$ select auth.uid() is not null and not exists(select 1 from public.app_users where uid=auth.uid()::text and status='Suspended') $$;
create or replace function public.in_room(room text) returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.docs where collection='comms_rooms' and id=room and data->'memberUids' ? auth.uid()::text) $$;

do $$ declare t text; begin
  foreach t in array array['students','scores','attendance','teachers','app_settings','activity_log','app_users','docs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
  execute 'create policy staff on public.activity_log for all to authenticated using (public.is_active()) with check (public.is_active())';
exception when duplicate_object then null; end $$;

-- Admins: everything. Teachers: only the grade they are assigned to (all sections).
create or replace function public.my_role() returns text language sql stable security definer set search_path='' as
$$ select role from public.app_users where uid=auth.uid()::text and status='Active' $$;
create or replace function public.my_class(ck text) returns boolean language sql stable security definer set search_path='' as $$
  select public.is_manager() or exists(
    select 1 from public.teachers t, public.app_settings s, jsonb_each(case when jsonb_typeof(s.value)='object' then s.value else '{}' end) a
    where public.my_role() is not null and t.user_uid=auth.uid()::text
      and s.key in ('classTeachers','overallClassTeachers','sectionTeachers','subjectAllocations')
      and (a.key = regexp_replace(ck,'^MOCK[ _-]*','') or a.key ~ ('^'||regexp_replace(ck,'^MOCK[ _-]*','')||'[^0-9A-Za-z]'))
      and position('"'||t.row_key||'"' in a.value::text) > 0) $$;
create or replace function public.sees_all() returns boolean language sql stable security definer set search_path='' as
$$ select coalesce(public.my_role() <> 'Teacher', false) $$;

do $$ declare t text; begin
  foreach t in array array['students','scores','attendance'] loop
    execute format('create policy view_class on public.%I for select to authenticated using (public.sees_all() or public.my_class(class_key))', t);
    execute format('create policy edit_class on public.%I for all to authenticated using (public.my_class(class_key)) with check (public.my_class(class_key))', t);
  end loop; end $$;
create policy enrol on public.students for all to authenticated using (public.my_role() like '%Secretary') with check (public.my_role() like '%Secretary');

create policy read_teachers on public.teachers for select to authenticated using (public.is_active());
create policy manage_teachers on public.teachers for all to authenticated using (public.is_manager()) with check (public.is_manager());
create policy add_own_teacher on public.teachers for insert to authenticated with check (user_uid=auth.uid()::text);
create policy edit_own_teacher on public.teachers for update to authenticated using (user_uid=auth.uid()::text) with check (user_uid=auth.uid()::text);

-- Class assignments can only be changed by admins.
create policy read_settings on public.app_settings for select to authenticated using (public.is_active());
create policy manage_settings on public.app_settings for all to authenticated using (public.is_manager()) with check (public.is_manager());
create policy staff_settings on public.app_settings for all to authenticated
  using (public.is_active() and key not in ('classTeachers','overallClassTeachers','sectionTeachers','subjectAllocations'))
  with check (public.is_active() and key not in ('classTeachers','overallClassTeachers','sectionTeachers','subjectAllocations'));

-- Pupil IDs: OL-<year>-<6 characters>, unique across every class. Checked against all pupils.
create or replace function public.pupil_id() returns trigger language plpgsql security definer set search_path='' as $$
declare kept text; prior text;
begin
  select adm_no, data->>'previousAdmNo' into kept, prior from public.students
    where row_key=new.row_key and adm_no ~ '^OL-[0-9]{4}-[0-9A-F]{6}$' limit 1;
  if prior is not null then new.data := new.data || jsonb_build_object('previousAdmNo', prior); end if;
  if kept is not null then new.adm_no := kept; return new; end if;
  if coalesce(new.adm_no,'') ~ '^OL-[0-9]{4}-[0-9A-F]{6}$' and not exists(select 1 from public.students where adm_no=new.adm_no) then return new; end if;
  if coalesce(new.adm_no,'') <> '' then new.data := new.data || jsonb_build_object('previousAdmNo', new.adm_no); end if;
  loop
    new.adm_no := 'OL-'||to_char(now(),'YYYY')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
    exit when not exists(select 1 from public.students where adm_no=new.adm_no);
  end loop;
  return new;
end $$;
create trigger pupil_id before insert or update on public.students for each row execute function public.pupil_id();

-- Removed pupils are kept here with their marks and attendance.
create table public.deleted_students (id bigint generated always as identity primary key, deleted_at timestamptz not null default now(),
  deleted_by text, reason text, pupil jsonb not null, scores jsonb, attendance jsonb);
alter table public.deleted_students enable row level security;
grant select on public.deleted_students to authenticated;
create policy admins_only on public.deleted_students for select to authenticated using (public.is_manager());
create or replace function public.archive_pupil() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.deleted_students(deleted_by, pupil, scores, attendance) values (auth.uid()::text, to_jsonb(old),
    (select jsonb_agg(to_jsonb(s)) from public.scores s where (s.term_id,s.class_key,s.row_key)=(old.term_id,old.class_key,old.row_key)),
    (select jsonb_agg(to_jsonb(a)) from public.attendance a where (a.term_id,a.class_key,a.row_key)=(old.term_id,old.class_key,old.row_key)));
  return old;
end $$;
create trigger archive_pupil before delete on public.students for each row execute function public.archive_pupil();

create policy read_users on public.app_users for select to authenticated using (public.is_active());
create policy manage_users on public.app_users for all to authenticated using (public.is_manager()) with check (public.is_manager());
create policy add_self on public.app_users for insert to authenticated with check (uid=auth.uid()::text);
create policy edit_self on public.app_users for update to authenticated using (uid=auth.uid()::text and public.is_active()) with check (uid=auth.uid()::text);

create or replace function public.guard_users() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or public.is_manager() or current_setting('app.claim', true)='1' then return new; end if;
  if tg_op='UPDATE' then new.role := old.role; new.status := old.status;
  else
    if new.role = any(array['Developer','Super Administrator','Administrator','Head Teacher','Accountant','Bursar','Finance Officer','Auditor','Procurement Officer','Store Manager','HR','Secretary','Senior Secretary','Head Secretary']) then new.role := 'Teacher'; end if;
    new.role := coalesce(new.role,'Teacher');
    if new.status is distinct from 'Pending Approval' then new.status := 'Active'; end if;
  end if;
  return new;
end $$;
create trigger guard_users before insert or update on public.app_users for each row execute function public.guard_users();

create policy idx on public.docs for all to authenticated
  using (collection in ('username_index','nrc_index') and (data->>'uid'=auth.uid()::text or public.is_manager()))
  with check (collection in ('username_index','nrc_index') and (data->>'uid'=auth.uid()::text or public.is_manager()));
create policy reset_add on public.docs for insert to anon, authenticated with check (collection='password_reset_requests' and data->>'status'='Pending');
create policy reset_manage on public.docs for all to authenticated using (collection='password_reset_requests' and public.is_manager()) with check (collection='password_reset_requests' and public.is_manager());
create policy presence_read on public.docs for select to authenticated using (collection='presence' and public.is_active());
create policy presence_add on public.docs for insert to authenticated with check (collection='presence' and id=auth.uid()::text);
create policy presence_edit on public.docs for update to authenticated using (collection='presence' and id=auth.uid()::text) with check (collection='presence' and id=auth.uid()::text);
create policy rooms on public.docs for all to authenticated using (collection='comms_rooms' and public.is_active() and data->'memberUids' ? auth.uid()::text) with check (collection='comms_rooms' and public.is_active() and data->'memberUids' ? auth.uid()::text);
create policy messages on public.docs for all to authenticated
  using (collection like 'comms\_rooms/%/messages' and public.is_active() and public.in_room(split_part(collection,'/',2)))
  with check (collection like 'comms\_rooms/%/messages' and public.is_active() and public.in_room(split_part(collection,'/',2)) and data->>'senderUid'=auth.uid()::text);
grant insert on public.docs to anon;

create or replace function public.lookup_index(c text, k text) returns jsonb language sql stable security definer set search_path='' as
$$ select data from public.docs where collection=c and id=k and c in ('username_index','nrc_index') $$;
create or replace function public.patch_doc(c text, k text, path text[], val jsonb) returns void language sql security invoker set search_path='' as
$$ update public.docs set data=jsonb_set(data,path,val,true), updated_at=now() where collection=c and id=k $$;

-- One transaction per save. Runs as the signed-in user, so row level security applies.
create or replace function public.save_changes(ops jsonb) returns void language plpgsql security invoker set search_path='' as $$
declare o jsonb; t text; r jsonb; keys text[]; cols text; sets text; match text;
begin
  for o in select * from jsonb_array_elements(ops) loop
    t := o->>'t'; r := o->'row';
    if t not in ('students','scores','attendance','teachers','app_users','activity_log','app_settings') then raise exception 'Unknown table %', t; end if;
    select array_agg(a.attname::text) into keys from pg_catalog.pg_index i join pg_catalog.pg_attribute a on a.attrelid=i.indrelid and a.attnum=any(i.indkey)
      where i.indrelid=('public.'||t)::regclass and i.indisprimary;
    if o->>'op'='del' then
      select string_agg(format('x.%1$I = y.%1$I', k), ' and ') into match from unnest(keys) k;
      execute format('delete from public.%1$I x using jsonb_populate_record(null::public.%1$I, $1) y where %2$s', t, match) using r;
    else
      select string_agg(format('%I', k), ','), string_agg(format('%1$I=excluded.%1$I', k), ',') filter (where k <> all(keys)) into cols, sets from jsonb_object_keys(r) k;
      execute format('insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I, $1) on conflict (%3$s) do %4$s',
        t, cols, (select string_agg(format('%I', k), ',') from unnest(keys) k), coalesce('update set '||sets, 'nothing')) using r;
    end if;
  end loop;
end $$;

create or replace function public.claim_profile() returns boolean language plpgsql security definer set search_path='' as $$
declare me text := auth.uid()::text; mail text; old_id text;
begin
  select lower(email) into mail from auth.users where id=auth.uid() and email_confirmed_at is not null;
  select uid into old_id from public.app_users a where a.uid <> me and lower(a.email)=mail and length(a.uid) >= 20
    and not exists(select 1 from auth.users u where u.id::text=a.uid) limit 1;
  if old_id is null then return false; end if;
  perform set_config('app.claim','1',true);
  delete from public.app_users where uid=me;
  update public.app_users set uid=me where uid=old_id;
  update public.teachers set user_uid=me where user_uid=old_id;
  update public.app_settings set value=replace(value::text, old_id, me)::jsonb where value::text like '%'||old_id||'%';
  return true;
end $$;
revoke execute on function public.claim_profile() from public, anon;
grant execute on function public.claim_profile() to authenticated;
