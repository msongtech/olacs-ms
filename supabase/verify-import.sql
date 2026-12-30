-- Count-only verification. No student or staff details are returned.
select
  s.sha256,
  (select count(*) from ecole_import.student_entries e
    where e.snapshot_sha256 = s.sha256) as source_students,
  (select count(*) from ecole_import.students e
    where e.snapshot_sha256 = s.sha256) as staged_students,
  (select count(*) from ecole_import.staff_entries e
    where e.snapshot_sha256 = s.sha256) as teachers,
  (select count(*) from ecole_import.terms e
    where e.snapshot_sha256 = s.sha256) as terms,
  (select count(*) from ecole_import.classes e
    where e.snapshot_sha256 = s.sha256) as classes,
  (select count(*) from ecole_import.scores e
    where e.snapshot_sha256 = s.sha256) as scores
from ecole_import.snapshots s
order by s.imported_at desc;
