-- Synthetic transactional write test. All inserted rows are rolled back.
begin;
do $$
declare
  sample record;
  student_key text := gen_random_uuid()::text;
  enrollment_key text := gen_random_uuid()::text;
  roll_index integer;
  saved_value numeric;
begin
  select a.id as assessment_id, a.term_id, a.class_id, t.school_id
    into sample
  from ecole_school.assessments a
  join ecole_school.terms t on t.id=a.term_id
  order by a.id limit 1;
  if not found then raise exception 'No mapped assessment available for smoke test'; end if;
  select least(coalesce(min(source_row_index),0),0)-1 into roll_index
    from ecole_school.enrollments
    where term_id=sample.term_id and class_id=sample.class_id;
  insert into ecole_school.students (id,school_id,name)
    values (student_key,sample.school_id,'Synthetic smoke test');
  insert into ecole_school.enrollments
    (id,student_id,term_id,class_id,source_row_index,source_data)
    values (enrollment_key,student_key,sample.term_id,sample.class_id,roll_index,'{}');
  insert into ecole_school.scores (assessment_id,enrollment_id,value,source_value)
    values (sample.assessment_id,enrollment_key,70,'70');
  update ecole_school.scores set value=80, source_value='80'
    where assessment_id=sample.assessment_id and enrollment_id=enrollment_key;
  select value into saved_value from ecole_school.scores
    where assessment_id=sample.assessment_id and enrollment_id=enrollment_key;
  if saved_value is distinct from 80 then raise exception 'Score update failed'; end if;
end;
$$;
-- Exercise the same operations used by the application adapter.
do $$
declare
  r record;
  enrollment_key text;
  teacher_key text;
begin
  select t.school_id,a.term_id,a.class_id,sub.source_key into r
    from ecole_school.assessments a
    join ecole_school.terms t on t.id=a.term_id
    join ecole_school.subjects sub on sub.id=a.subject_id
    order by a.id limit 1;
  if not found then raise exception 'No assessment available'; end if;
  enrollment_key := ecole_school.save_enrollment(r.school_id,r.term_id,r.class_id,
    '{"name":"Synthetic smoke test","admNo":"TEST"}');
  perform ecole_school.save_enrollment(r.school_id,r.term_id,r.class_id,
    '{"name":"Synthetic edited test","admNo":"TEST"}',null,enrollment_key);
  perform ecole_school.save_score(enrollment_key,r.source_key,'smoke-test',82);
  perform ecole_school.save_attendance(enrollment_key,'2026-01-15','late');
  teacher_key := ecole_school.save_teacher(r.school_id,'{"name":"Synthetic smoke teacher"}');
  if not exists (select 1 from ecole_school.enrollments e join ecole_school.students s
    on s.id=e.student_id where e.id=enrollment_key and s.name='Synthetic edited test')
    or not exists (select 1 from ecole_school.scores where enrollment_id=enrollment_key and value=82)
    or not exists (select 1 from ecole_school.attendance_records where enrollment_id=enrollment_key and status='late')
    or not exists (select 1 from ecole_school.teachers where id=teacher_key) then
    raise exception 'School record operation failed';
  end if;
end;
$$;
rollback;
