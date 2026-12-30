-- Run after the snapshot import. This populates relational staging from every
-- imported snapshot; rerunning it leaves existing staging rows unchanged.
begin;

insert into ecole_import.terms
  (snapshot_sha256, term_key, name, academic_year, source_data)
select s.sha256, t.key, m.value->>'name', m.value->>'academicYear',
       coalesce(m.value, '{}'::jsonb)
from ecole_import.snapshots s
cross join lateral jsonb_each(s.source_data->'students') t
left join lateral (
  select item.value
  from jsonb_array_elements(
    case when jsonb_typeof(s.source_data#>'{meta,terms}') = 'array'
      then s.source_data#>'{meta,terms}' else '[]'::jsonb end
  ) item
  where item.value->>'id' = t.key
  limit 1
) m on true
on conflict do nothing;

insert into ecole_import.classes (snapshot_sha256, term_key, class_key)
select s.sha256, t.key, c.key
from ecole_import.snapshots s
cross join lateral jsonb_each(s.source_data->'students') t
cross join lateral jsonb_each(t.value) c
on conflict do nothing;

insert into ecole_import.students
  (snapshot_sha256, term_key, class_key, row_index, source_id,
   name, admission_number, source_data)
select snapshot_sha256, term_key, class_key, row_index, source_id,
       source_data->>'name', source_data->>'admNo', source_data
from ecole_import.student_entries
on conflict do nothing;

insert into ecole_import.scores
  (snapshot_sha256, term_key, class_key, row_index,
   subject_key, assessment_key, score_value)
select s.snapshot_sha256, s.term_key, s.class_key, s.row_index,
       subject.key, assessment.key, assessment.value
from ecole_import.students s
cross join lateral jsonb_each(
  case when jsonb_typeof(s.source_data->'scores') = 'object'
    then s.source_data->'scores' else '{}'::jsonb end
) subject
cross join lateral jsonb_each(
  case when jsonb_typeof(subject.value) = 'object'
    then subject.value else '{}'::jsonb end
) assessment
on conflict do nothing;

commit;
