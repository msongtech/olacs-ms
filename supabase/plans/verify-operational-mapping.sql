-- Run after copying a snapshot. Count-only output contains no pupil details.
select s.snapshot_sha256,
  (select count(*) from ecole_import.students x where x.snapshot_sha256=s.snapshot_sha256) as staged_enrollment_rows,
  (select count(*) from ecole_school.enrollments x join ecole_school.terms t on t.id=x.term_id
    where t.school_id=s.id) as mapped_enrollments,
  (select count(*) from ecole_school.students x where x.school_id=s.id) as distinct_students,
  (select count(*) from ecole_import.staff_entries x where x.snapshot_sha256=s.snapshot_sha256) as staged_teachers,
  (select count(*) from ecole_school.teachers x where x.school_id=s.id) as mapped_teachers,
  (select count(*) from ecole_import.scores x where x.snapshot_sha256=s.snapshot_sha256) as staged_scores,
  (select count(*) from ecole_school.scores x join ecole_school.assessments a on a.id=x.assessment_id
    join ecole_school.terms t on t.id=a.term_id where t.school_id=s.id) as mapped_scores,
  (select count(*) from ecole_school.scores x join ecole_school.assessments a on a.id=x.assessment_id
    join ecole_school.terms t on t.id=a.term_id where t.school_id=s.id and x.value is null) as non_numeric_scores,
  (select count(*) from ecole_school.attendance_records x join ecole_school.attendance_sessions a on a.id=x.session_id
    join ecole_school.terms t on t.id=a.term_id where t.school_id=s.id) as mapped_attendance_marks,
  (select count(*) from ecole_school.assignments x join ecole_school.teachers t on t.id=x.teacher_id
    where t.school_id=s.id) as mapped_assignments,
  (select count(*) from ecole_school.transactions x where x.school_id=s.id) as transaction_rows,
  (select count(*) from ecole_school.payroll x where x.school_id=s.id) as payroll_rows,
  (select count(*) from ecole_school.inventory x where x.school_id=s.id) as inventory_and_asset_rows,
  (select count(*) from ecole_school.reports x where x.school_id=s.id) as report_rows,
  (select count(*) from ecole_school.logs x where x.school_id=s.id) as log_rows
from ecole_school.schools s;

-- Count rows needing identity review and attendance marks omitted by the mapper.
select snapshot_sha256, count(*) as enrollment_rows_without_safe_admission_match
from ecole_school.student_mapping where matched_admission is null
group by snapshot_sha256;

select a.snapshot_sha256, count(*) as source_marks,
  count(*) filter (where r.enrollment_id is null) as unmapped_marks
from ecole_import.attendance_groups a
cross join lateral jsonb_each(case when jsonb_typeof(a.source_data)='object'
  then a.source_data else '{}'::jsonb end) d
cross join lateral jsonb_each(case when jsonb_typeof(d.value)='object'
  then d.value else '{}'::jsonb end) v
left join ecole_school.student_mapping m on m.snapshot_sha256=a.snapshot_sha256
  and m.term_key=a.term_key and m.class_key=a.class_key and m.row_index::text=v.key
left join ecole_school.attendance_sessions ses on ses.id=ecole_school.key(
  jsonb_build_array(a.snapshot_sha256,'attendance',a.term_key,a.class_key,d.key))
left join ecole_school.attendance_records r on r.session_id=ses.id and r.enrollment_id=m.enrollment_id
group by a.snapshot_sha256;
