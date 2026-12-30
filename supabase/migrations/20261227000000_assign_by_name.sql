-- The app stores class assignments by teacher NAME.
create or replace function public.my_class(ck text) returns boolean language sql stable security definer set search_path='' as $$
  select public.is_manager() or exists(
    select 1 from public.teachers t, public.app_settings s, jsonb_each(case when jsonb_typeof(s.value)='object' then s.value else '{}' end) a
    where public.my_role() is not null and t.user_uid=auth.uid()::text and coalesce(t.name,'')<>''
      and s.key in ('classTeachers','overallClassTeachers','sectionTeachers','subjectAllocations')
      and (a.key = regexp_replace(ck,'^MOCK[ _-]*','') or a.key ~ ('^'||regexp_replace(ck,'^MOCK[ _-]*','')||'[^0-9A-Za-z]'))
      and position(to_jsonb(t.name)::text in a.value::text) > 0) $$;

-- Because names grant access, only admins may rename a teacher or reuse an existing name.
create or replace function public.guard_teacher() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or public.is_manager() or current_setting('app.claim', true)='1' then return new; end if;
  if exists(select 1 from public.teachers where row_key=new.row_key) then
    select name, user_uid into new.name, new.user_uid from public.teachers where row_key=new.row_key;
  elsif exists(select 1 from public.teachers where lower(name)=lower(new.name)) then
    new.name := new.name || ' (unlinked)';
  end if;
  return new;
end $$;
create or replace trigger guard_teacher before insert or update on public.teachers for each row execute function public.guard_teacher();
