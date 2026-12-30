-- Which of these IDs already belong to a pupil anywhere in the school (current or earlier number)?
create or replace function public.taken_pupil_ids(ids text[]) returns setof text language sql stable security definer set search_path='' as $$
  select distinct x from unnest(ids) x where public.is_active() and exists(
    select 1 from public.students s where upper(s.adm_no)=upper(x) or upper(s.data->>'previousAdmNo')=upper(x)) $$;
revoke execute on function public.taken_pupil_ids(text[]) from public, anon;
grant execute on function public.taken_pupil_ids(text[]) to authenticated;
