-- Local review plan. Requires the existing ecole_import staging tables.
-- Creates a separate relational model. No snapshot is copied until
-- CALL ecole_school.copy_snapshot('<sha256>') is run explicitly.
begin;
create schema if not exists ecole_school;

create or replace function ecole_school.key(parts jsonb)
returns text language sql immutable strict as $$
  select md5(parts::text)
$$;

create table if not exists ecole_school.schools (
  id text primary key, snapshot_sha256 text not null unique
    references ecole_import.snapshots(sha256), name text not null
);
create table if not exists ecole_school.academic_years (
  id text primary key, school_id text not null references ecole_school.schools(id),
  name text not null
);
create table if not exists ecole_school.terms (
  id text primary key, school_id text not null references ecole_school.schools(id),
  academic_year_id text references ecole_school.academic_years(id),
  source_key text not null, name text
);
create table if not exists ecole_school.classes (
  id text primary key, school_id text not null references ecole_school.schools(id),
  source_key text not null, unique (school_id, source_key)
);
create table if not exists ecole_school.students (
  id text primary key, school_id text not null references ecole_school.schools(id),
  admission_number text, name text
);
create table if not exists ecole_school.enrollments (
  id text primary key, student_id text not null references ecole_school.students(id),
  term_id text not null references ecole_school.terms(id),
  class_id text not null references ecole_school.classes(id),
  section text, source_row_index integer not null, source_data jsonb not null,
  unique (term_id, class_id, source_row_index)
);
create table if not exists ecole_school.guardians (
  id text primary key, student_id text not null references ecole_school.students(id),
  name text, phone text, address text
);
create table if not exists ecole_school.teachers (
  id text primary key, school_id text not null references ecole_school.schools(id),
  source_row_index integer not null, name text, teacher_number text,
  source_data jsonb not null, unique (school_id, source_row_index)
);
create table if not exists ecole_school.subjects (
  id text primary key, school_id text not null references ecole_school.schools(id),
  source_key text not null, unique (school_id, source_key)
);
create table if not exists ecole_school.class_subjects (
  class_id text not null references ecole_school.classes(id),
  subject_id text not null references ecole_school.subjects(id),
  primary key (class_id, subject_id)
);
create table if not exists ecole_school.assignments (
  id text primary key, teacher_id text not null references ecole_school.teachers(id),
  class_id text not null references ecole_school.classes(id),
  subject_id text references ecole_school.subjects(id),
  term_id text references ecole_school.terms(id)
);
create table if not exists ecole_school.assessments (
  id text primary key, term_id text not null references ecole_school.terms(id),
  class_id text not null references ecole_school.classes(id),
  subject_id text not null references ecole_school.subjects(id), source_key text not null
);
create table if not exists ecole_school.scores (
  assessment_id text not null references ecole_school.assessments(id),
  enrollment_id text not null references ecole_school.enrollments(id),
  value numeric, source_value jsonb, primary key (assessment_id, enrollment_id)
);
create table if not exists ecole_school.attendance_sessions (
  id text primary key, term_id text not null references ecole_school.terms(id),
  class_id text not null references ecole_school.classes(id), session_date date not null
);
create table if not exists ecole_school.attendance_records (
  session_id text not null references ecole_school.attendance_sessions(id),
  enrollment_id text not null references ecole_school.enrollments(id),
  status text not null, primary key (session_id, enrollment_id)
);
create table if not exists ecole_school.settings (
  school_id text primary key references ecole_school.schools(id), data jsonb not null
);
-- Structures for later mappings. These are intentionally left empty by the copy.
create table if not exists ecole_school.transactions (
  id text primary key, school_id text not null references ecole_school.schools(id),
  source_key text, data jsonb not null
);
create table if not exists ecole_school.payroll (
  id text primary key, school_id text not null references ecole_school.schools(id),
  source_key text, data jsonb not null
);
create table if not exists ecole_school.inventory (
  id text primary key, school_id text not null references ecole_school.schools(id),
  source_key text, data jsonb not null
);
create table if not exists ecole_school.reports (
  id text primary key, school_id text not null references ecole_school.schools(id),
  source_key text, data jsonb not null
);
create table if not exists ecole_school.logs (
  id text primary key, school_id text not null references ecole_school.schools(id),
  source_key text, data jsonb not null
);

-- Only merge an admission number across terms if it occurs once per term
-- and has one normalized name. All other rows retain separate identities.
create or replace view ecole_school.student_mapping as
with per_term as (
  select snapshot_sha256, upper(trim(admission_number)) as adm, term_key, count(*) as n
  from ecole_import.students where nullif(trim(admission_number),'') is not null
  group by 1,2,3
), eligible as (
  select p.snapshot_sha256, p.adm
  from per_term p join ecole_import.students s
    on s.snapshot_sha256=p.snapshot_sha256 and upper(trim(s.admission_number))=p.adm
  group by 1,2
  having max(p.n)=1 and count(distinct lower(nullif(trim(s.name),'')))=1
    and bool_and(nullif(trim(s.name),'') is not null)
)
select s.*, e.adm as matched_admission,
  ecole_school.key(case when e.adm is not null
    then jsonb_build_array(s.snapshot_sha256,'student-admission',e.adm)
    else jsonb_build_array(s.snapshot_sha256,'student-row',s.term_key,s.class_key,s.row_index)
    end) as student_id,
  ecole_school.key(jsonb_build_array(s.snapshot_sha256,'enrollment',s.term_key,s.class_key,s.row_index)) as enrollment_id,
  ecole_school.key(jsonb_build_array(s.snapshot_sha256,'term',s.term_key)) as term_id,
  ecole_school.key(jsonb_build_array(s.snapshot_sha256,'class',s.class_key)) as class_id
from ecole_import.students s left join eligible e
  on e.snapshot_sha256=s.snapshot_sha256 and e.adm=upper(trim(s.admission_number));

create or replace procedure ecole_school.copy_snapshot(p_sha text)
language plpgsql as $$
declare sid text := ecole_school.key(jsonb_build_array(p_sha,'school'));
begin
  if not exists (select 1 from ecole_import.snapshots where sha256=p_sha) then
    raise exception 'Snapshot not found';
  end if;
  insert into ecole_school.schools
    select sid, sha256, school_name from ecole_import.snapshots where sha256=p_sha
    on conflict do nothing;
  insert into ecole_school.academic_years
    select distinct ecole_school.key(jsonb_build_array(p_sha,'year',trim(academic_year))),
      sid, trim(academic_year) from ecole_import.terms
    where snapshot_sha256=p_sha and nullif(trim(academic_year),'') is not null
    on conflict do nothing;
  insert into ecole_school.terms
    select ecole_school.key(jsonb_build_array(p_sha,'term',term_key)), sid,
      case when nullif(trim(academic_year),'') is not null then
        ecole_school.key(jsonb_build_array(p_sha,'year',trim(academic_year))) end,
      term_key, name from ecole_import.terms where snapshot_sha256=p_sha
    on conflict do nothing;
  insert into ecole_school.classes
    select distinct ecole_school.key(jsonb_build_array(p_sha,'class',class_key)),sid,class_key
    from ecole_import.classes where snapshot_sha256=p_sha on conflict do nothing;
  insert into ecole_school.students
    select distinct on (student_id) student_id,sid,admission_number,name
    from ecole_school.student_mapping where snapshot_sha256=p_sha
    order by student_id,term_key,class_key,row_index on conflict do nothing;
  insert into ecole_school.enrollments
    select enrollment_id,student_id,term_id,class_id,
      nullif(source_data->>'section',''),row_index,source_data
    from ecole_school.student_mapping where snapshot_sha256=p_sha on conflict do nothing;
  insert into ecole_school.guardians
    select distinct ecole_school.key(jsonb_build_array(p_sha,'guardian',student_id,
      source_data->>'guardianName',source_data->>'guardianPhone',source_data->>'guardianAddress')),
      student_id,nullif(source_data->>'guardianName',''),nullif(source_data->>'guardianPhone',''),
      nullif(source_data->>'guardianAddress','')
    from ecole_school.student_mapping where snapshot_sha256=p_sha
      and coalesce(nullif(source_data->>'guardianName',''),nullif(source_data->>'guardianPhone',''),
        nullif(source_data->>'guardianAddress','')) is not null on conflict do nothing;
  insert into ecole_school.teachers
    select ecole_school.key(jsonb_build_array(p_sha,'teacher',row_index)),sid,row_index,
      source_data->>'name',source_data->>'teacherId',source_data
    from ecole_import.staff_entries where snapshot_sha256=p_sha on conflict do nothing;
  insert into ecole_school.subjects
    select distinct ecole_school.key(jsonb_build_array(p_sha,'subject',subject_key)),sid,subject_key
    from ecole_import.scores where snapshot_sha256=p_sha
    union
    select distinct ecole_school.key(jsonb_build_array(p_sha,'subject',source_data #>> '{}')),
      sid,source_data #>> '{}' from ecole_import.class_subject_entries
    where snapshot_sha256=p_sha and jsonb_typeof(source_data)='string'
    on conflict do nothing;
  insert into ecole_school.class_subjects
    select distinct ecole_school.key(jsonb_build_array(p_sha,'class',class_key)),
      ecole_school.key(jsonb_build_array(p_sha,'subject',source_data #>> '{}'))
    from ecole_import.class_subject_entries c
    where snapshot_sha256=p_sha and jsonb_typeof(source_data)='string'
      and exists (select 1 from ecole_school.classes k where k.id=
        ecole_school.key(jsonb_build_array(p_sha,'class',c.class_key)))
    on conflict do nothing;
  insert into ecole_school.assessments
    select distinct ecole_school.key(jsonb_build_array(p_sha,'assessment',term_key,class_key,subject_key,assessment_key)),
      ecole_school.key(jsonb_build_array(p_sha,'term',term_key)),
      ecole_school.key(jsonb_build_array(p_sha,'class',class_key)),
      ecole_school.key(jsonb_build_array(p_sha,'subject',subject_key)),assessment_key
    from ecole_import.scores where snapshot_sha256=p_sha on conflict do nothing;
  insert into ecole_school.scores
    select ecole_school.key(jsonb_build_array(p_sha,'assessment',term_key,class_key,subject_key,assessment_key)),
      ecole_school.key(jsonb_build_array(p_sha,'enrollment',term_key,class_key,row_index)),
      case when (score_value #>> '{}') ~ '^-?[0-9]{1,9}([.][0-9]{1,9})?$'
        then (score_value #>> '{}')::numeric end, score_value
    from ecole_import.scores where snapshot_sha256=p_sha on conflict do nothing;
  -- Legacy allocations contain teacher names. Resolve only unique exact names.
  insert into ecole_school.assignments
    with unique_teachers as (
      select name, min(id) as id from ecole_school.teachers
      where school_id=sid and nullif(name,'') is not null
      group by name having count(*)=1
    ), allocations as (
      select e.entry_key, a.key as allocation_key, a.value #>> '{}' as teacher_name
      from ecole_import.application_entries e
      cross join lateral jsonb_each(case when jsonb_typeof(e.entry_value)='object'
        then e.entry_value else '{}'::jsonb end) a
      where e.snapshot_sha256=p_sha and e.entry_key in
        ('subjectAllocations','classTeachers','overallClassTeachers')
        and jsonb_typeof(a.value)='string'
    )
    select ecole_school.key(jsonb_build_array(p_sha,'assignment',a.entry_key,a.allocation_key)),
      t.id,c.id,case when a.entry_key='subjectAllocations' then sub.id end,null
    from allocations a join unique_teachers t on t.name=a.teacher_name
    join ecole_school.classes c on c.school_id=sid and c.source_key=
      case when a.entry_key='subjectAllocations' then split_part(a.allocation_key,'::',1)
        else a.allocation_key end
    left join ecole_school.subjects sub on sub.school_id=sid and
      sub.source_key=split_part(a.allocation_key,'::',2)
    where a.entry_key<>'subjectAllocations' or
      (position('::' in a.allocation_key)>0 and sub.id is not null)
    on conflict do nothing;
  -- Attendance indices refer to the original class roll order.
  insert into ecole_school.attendance_sessions
    select distinct ecole_school.key(jsonb_build_array(p_sha,'attendance',a.term_key,a.class_key,d.key)),
      ecole_school.key(jsonb_build_array(p_sha,'term',a.term_key)),
      ecole_school.key(jsonb_build_array(p_sha,'class',a.class_key)),d.key::date
    from ecole_import.attendance_groups a
    cross join lateral jsonb_each(case when jsonb_typeof(a.source_data)='object'
      then a.source_data else '{}'::jsonb end) d
    where a.snapshot_sha256=p_sha and pg_input_is_valid(d.key,'date')
      and d.key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' and jsonb_typeof(d.value)='object'
      and exists (select 1 from ecole_school.classes c where c.id=
        ecole_school.key(jsonb_build_array(p_sha,'class',a.class_key)))
    on conflict do nothing;
  insert into ecole_school.attendance_records
    select ecole_school.key(jsonb_build_array(p_sha,'attendance',a.term_key,a.class_key,d.key)),
      s.enrollment_id,lower(trim(v.value #>> '{}'))
    from ecole_import.attendance_groups a
    cross join lateral jsonb_each(case when jsonb_typeof(a.source_data)='object'
      then a.source_data else '{}'::jsonb end) d
    cross join lateral jsonb_each(case when jsonb_typeof(d.value)='object'
      then d.value else '{}'::jsonb end) v
    join ecole_school.student_mapping s on s.snapshot_sha256=a.snapshot_sha256
      and s.term_key=a.term_key and s.class_key=a.class_key and s.row_index::text=v.key
    where a.snapshot_sha256=p_sha and lower(trim(v.value #>> '{}')) in ('present','absent','late')
      and exists (select 1 from ecole_school.attendance_sessions x where x.id=
        ecole_school.key(jsonb_build_array(p_sha,'attendance',a.term_key,a.class_key,d.key)))
    on conflict do nothing;
  insert into ecole_school.settings
    select sid,source_data from ecole_import.school_settings where snapshot_sha256=p_sha
    on conflict do nothing;
  -- Preserve finance and administrative rows with their original fields.
  -- Accounting amounts and relationships need separate reconciliation.
  insert into ecole_school.transactions
    select ecole_school.key(jsonb_build_array(p_sha,'transaction',e.entry_key,r.ordinality)),
      sid,e.entry_key || ':' || r.ordinality,r.value
    from ecole_import.application_entries e
    cross join lateral jsonb_array_elements(case when jsonb_typeof(e.entry_value)='array'
      then e.entry_value else '[]'::jsonb end) with ordinality r(value,ordinality)
    where e.snapshot_sha256=p_sha and e.entry_key like 'financeTransactions:%'
    on conflict do nothing;
  insert into ecole_school.payroll
    select ecole_school.key(jsonb_build_array(p_sha,'payroll',e.entry_key,r.ordinality)),
      sid,e.entry_key || ':' || r.ordinality,r.value
    from ecole_import.application_entries e
    cross join lateral jsonb_array_elements(case when jsonb_typeof(e.entry_value)='array'
      then e.entry_value else '[]'::jsonb end) with ordinality r(value,ordinality)
    where e.snapshot_sha256=p_sha and e.entry_key like 'payrollHistory:%'
    on conflict do nothing;
  insert into ecole_school.inventory
    select ecole_school.key(jsonb_build_array(p_sha,'inventory',e.entry_key,r.ordinality)),
      sid,e.entry_key || ':' || r.ordinality,r.value
    from ecole_import.application_entries e
    cross join lateral jsonb_array_elements(case when jsonb_typeof(e.entry_value)='array'
      then e.entry_value else '[]'::jsonb end) with ordinality r(value,ordinality)
    where e.snapshot_sha256=p_sha and e.entry_key in ('inventoryStock','fixedAssets')
    on conflict do nothing;
  insert into ecole_school.logs
    select ecole_school.key(jsonb_build_array(p_sha,'log',r.ordinality)),
      sid,'logs:' || r.ordinality,r.value
    from ecole_import.application_entries e
    cross join lateral jsonb_array_elements(case when jsonb_typeof(e.entry_value)='array'
      then e.entry_value else '[]'::jsonb end) with ordinality r(value,ordinality)
    where e.snapshot_sha256=p_sha and e.entry_key='logs'
    on conflict do nothing;
  insert into ecole_school.reports
    select ecole_school.key(jsonb_build_array(p_sha,'report',r.ordinality)),
      sid,'reports:' || r.ordinality,r.value
    from ecole_import.application_entries e
    cross join lateral jsonb_array_elements(case when jsonb_typeof(e.entry_value)='array'
      then e.entry_value else '[]'::jsonb end) with ordinality r(value,ordinality)
    where e.snapshot_sha256=p_sha and e.entry_key='reports'
    on conflict do nothing;
end;
$$;
commit;
