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
