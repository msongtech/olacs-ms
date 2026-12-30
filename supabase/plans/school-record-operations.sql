-- Data operations for the relational school model. Install after the mapping.
-- Each function runs as a single database statement.
create or replace function ecole_school.save_enrollment(
  p_school_id text, p_term_id text, p_class_id text, p_data jsonb,
  p_student_id text default null, p_enrollment_id text default null
) returns text language plpgsql as $$
declare
  student_key text := p_student_id;
  enrollment_key text := p_enrollment_id;
  snapshot_key text;
  roll_index integer;
begin
  if jsonb_typeof(p_data) is distinct from 'object'
    or nullif(trim(p_data->>'name'),'') is null then
    raise exception 'A student name is required';
  end if;
  select snapshot_sha256 into snapshot_key from ecole_school.schools where id=p_school_id;
  if not found or not exists (select 1 from ecole_school.terms
    where id=p_term_id and school_id=p_school_id)
    or not exists (select 1 from ecole_school.classes
      where id=p_class_id and school_id=p_school_id) then
    raise exception 'School, term or class not found';
  end if;
  if enrollment_key is not null then
    select e.student_id into student_key from ecole_school.enrollments e
      where e.id=enrollment_key and e.term_id=p_term_id and e.class_id=p_class_id;
    if not found then raise exception 'Enrollment not found in selected class'; end if;
  end if;
  if student_key is null then
    student_key := gen_random_uuid()::text;
    insert into ecole_school.students (id,school_id,admission_number,name)
      values (student_key,p_school_id,nullif(p_data->>'admNo',''),p_data->>'name');
  else
    update ecole_school.students set admission_number=nullif(p_data->>'admNo',''),
      name=p_data->>'name' where id=student_key and school_id=p_school_id;
    if not found then raise exception 'Student not found in selected school'; end if;
  end if;
  if enrollment_key is null then
    perform pg_advisory_xact_lock(hashtextextended(p_term_id || ':' || p_class_id,0));
    select coalesce(max(source_row_index),-1)+1 into roll_index
      from ecole_school.enrollments where term_id=p_term_id and class_id=p_class_id;
    enrollment_key := gen_random_uuid()::text;
    insert into ecole_school.enrollments
      (id,student_id,term_id,class_id,section,source_row_index,source_data)
      values (enrollment_key,student_key,p_term_id,p_class_id,nullif(p_data->>'section',''),roll_index,p_data);
  else
    update ecole_school.enrollments set section=nullif(p_data->>'section',''),
      source_data=source_data || p_data where id=enrollment_key;
  end if;
  if coalesce(nullif(p_data->>'guardianName',''),nullif(p_data->>'guardianPhone',''),
    nullif(p_data->>'guardianAddress','')) is not null then
    insert into ecole_school.guardians (id,student_id,name,phone,address)
      values (ecole_school.key(jsonb_build_array(snapshot_key,'guardian',student_key,
        p_data->>'guardianName',p_data->>'guardianPhone',p_data->>'guardianAddress')),
        student_key,nullif(p_data->>'guardianName',''),nullif(p_data->>'guardianPhone',''),
        nullif(p_data->>'guardianAddress','')) on conflict do nothing;
  end if;
  return enrollment_key;
end;
$$;

create or replace function ecole_school.save_score(
  p_enrollment_id text, p_subject_key text, p_assessment_key text, p_value numeric
) returns text language plpgsql as $$
declare
  r record;
  subject_id_value text;
  assessment_id_value text;
begin
  if nullif(trim(p_subject_key),'') is null or nullif(trim(p_assessment_key),'') is null
    or p_value is null then raise exception 'Subject, assessment and score are required'; end if;
  select e.term_id,e.class_id,t.school_id,s.snapshot_sha256 into r
    from ecole_school.enrollments e join ecole_school.terms t on t.id=e.term_id
    join ecole_school.schools s on s.id=t.school_id where e.id=p_enrollment_id;
  if not found then raise exception 'Enrollment not found'; end if;
  perform pg_advisory_xact_lock(hashtextextended(r.term_id || ':' || r.class_id || ':' ||
    p_subject_key || ':' || p_assessment_key,0));
  subject_id_value := ecole_school.key(jsonb_build_array(r.snapshot_sha256,'subject',p_subject_key));
  insert into ecole_school.subjects (id,school_id,source_key)
    values (subject_id_value,r.school_id,p_subject_key) on conflict do nothing;
  select id into assessment_id_value from ecole_school.assessments
    where term_id=r.term_id and class_id=r.class_id
      and subject_id=subject_id_value and source_key=p_assessment_key limit 1;
  if not found then
    assessment_id_value := ecole_school.key(jsonb_build_array(r.snapshot_sha256,'assessment',
      (select source_key from ecole_school.terms where id=r.term_id),
      (select source_key from ecole_school.classes where id=r.class_id),p_subject_key,p_assessment_key));
    insert into ecole_school.assessments (id,term_id,class_id,subject_id,source_key)
      values (assessment_id_value,r.term_id,r.class_id,subject_id_value,p_assessment_key);
  end if;
  insert into ecole_school.scores (assessment_id,enrollment_id,value,source_value)
    values (assessment_id_value,p_enrollment_id,p_value,to_jsonb(p_value))
    on conflict (assessment_id,enrollment_id) do update
      set value=excluded.value,source_value=excluded.source_value;
  return assessment_id_value;
end;
$$;

create or replace function ecole_school.save_attendance(
  p_enrollment_id text, p_date date, p_status text
) returns text language plpgsql as $$
declare r record; session_key text;
begin
  if p_date is null or p_status is null or p_status not in ('present','absent','late') then
    raise exception 'Date and attendance status are required';
  end if;
  select e.term_id,e.class_id,t.source_key as term_key,c.source_key as class_key,
    s.snapshot_sha256 into r from ecole_school.enrollments e
    join ecole_school.terms t on t.id=e.term_id
    join ecole_school.classes c on c.id=e.class_id
    join ecole_school.schools s on s.id=t.school_id where e.id=p_enrollment_id;
  if not found then raise exception 'Enrollment not found'; end if;
  session_key := ecole_school.key(jsonb_build_array(r.snapshot_sha256,'attendance',
    r.term_key,r.class_key,to_char(p_date,'YYYY-MM-DD')));
  insert into ecole_school.attendance_sessions (id,term_id,class_id,session_date)
    values (session_key,r.term_id,r.class_id,p_date) on conflict do nothing;
  insert into ecole_school.attendance_records (session_id,enrollment_id,status)
    values (session_key,p_enrollment_id,p_status)
    on conflict (session_id,enrollment_id) do update set status=excluded.status;
  return session_key;
end;
$$;

create or replace function ecole_school.save_teacher(
  p_school_id text, p_data jsonb, p_teacher_id text default null
) returns text language plpgsql as $$
declare teacher_key text := p_teacher_id; row_index integer;
begin
  if jsonb_typeof(p_data) is distinct from 'object'
    or nullif(trim(p_data->>'name'),'') is null then raise exception 'Teacher name is required'; end if;
  if teacher_key is null then
    perform pg_advisory_xact_lock(hashtextextended(p_school_id || ':teachers',0));
    select least(coalesce(min(source_row_index),0),0)-1 into row_index
      from ecole_school.teachers where school_id=p_school_id;
    teacher_key := gen_random_uuid()::text;
    insert into ecole_school.teachers (id,school_id,source_row_index,name,teacher_number,source_data)
      values (teacher_key,p_school_id,row_index,p_data->>'name',p_data->>'teacherId',p_data);
  else
    update ecole_school.teachers set name=p_data->>'name',teacher_number=p_data->>'teacherId',
      source_data=source_data || p_data where id=teacher_key and school_id=p_school_id;
    if not found then raise exception 'Teacher not found in selected school'; end if;
  end if;
  return teacher_key;
end;
$$;
