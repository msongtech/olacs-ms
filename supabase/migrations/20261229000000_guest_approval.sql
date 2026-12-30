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
