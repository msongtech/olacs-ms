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
