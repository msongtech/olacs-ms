// Run with Node and @electric-sql/pglite installed as a development dependency.
// PGLITE_MODULE_PATH can point to an external test installation.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const localModule = globalThis.PGLITE_MODULE_PATH || process.env.PGLITE_MODULE_PATH;
const moduleName = localModule ? pathToFileURL(localModule).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleName);
const db = new PGlite();
const sql = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
try {
  for (const file of [
    'supabase/migrations/20261224000000_backup_staging.sql',
    'supabase/migrations/20261224000001_normalized_import.sql',
    'supabase/migrations/20261224000002_remaining_backup_sections.sql'
  ]) await db.exec(await sql(file));
  await db.exec(`
    insert into ecole_import.snapshots (sha256,school_name,source_data)
      values ('sample','Sample School','{}');
    insert into ecole_import.terms (snapshot_sha256,term_key,name,academic_year)
      values ('sample','t1','Term 1','2026'),('sample','t2','Term 2','2026');
    insert into ecole_import.classes values ('sample','t1','G1'),('sample','t2','G2');
    insert into ecole_import.students
      (snapshot_sha256,term_key,class_key,row_index,name,admission_number,source_data)
      values ('sample','t1','G1',0,'Sample A','A1','{"section":"A","guardianName":"Guardian"}'),
        ('sample','t2','G2',0,'Sample A','A1','{}'),
        ('sample','t2','G2',1,'Sample B','DUP','{}'),
        ('sample','t2','G2',2,'Sample C','DUP','{}');
    insert into ecole_import.scores values
      ('sample','t1','G1',0,'MATH','cat1','75'),
      ('sample','t2','G2',0,'MATH','cat1','"absent"');
    insert into ecole_import.staff_entries values ('sample',0,'{"name":"Teacher A","teacherId":"T1"}');
    insert into ecole_import.class_subject_entries values ('sample','G1',1,'"MATH"');
    insert into ecole_import.attendance_groups values
      ('sample','t1','G1','{"2026-01-15":{"0":"present","9":"absent"},"bad-date":{"0":"late"}}');
    insert into ecole_import.application_entries values
      ('sample','subjectAllocations','{"G1::MATH":"Teacher A"}'),
      ('sample','financeTransactions:t1','[{"amount":10}]'),
      ('sample','payrollHistory:t1','[{"amount":20}]'),
      ('sample','inventoryStock','[{"quantity":3}]');
  `);
  await db.exec(await sql('supabase/plans/operational-school-mapping.sql'));
  await db.exec("call ecole_school.copy_snapshot('sample')");
  await db.exec("call ecole_school.copy_snapshot('sample')");
  const counts = (await db.query(`select
    (select count(*)::int from ecole_school.students) students,
    (select count(*)::int from ecole_school.enrollments) enrollments,
    (select count(*)::int from ecole_school.teachers) teachers,
    (select count(*)::int from ecole_school.scores) scores,
    (select count(*)::int from ecole_school.scores where value is null) non_numeric,
    (select count(*)::int from ecole_school.attendance_records) attendance,
    (select count(*)::int from ecole_school.assignments) assignments,
    (select count(*)::int from ecole_school.transactions) transactions,
    (select count(*)::int from ecole_school.payroll) payroll,
    (select count(*)::int from ecole_school.inventory) inventory
  `)).rows[0];
  assert.deepEqual(counts, {students:3,enrollments:4,teachers:1,scores:2,
    non_numeric:1,attendance:1,assignments:1,transactions:1,payroll:1,inventory:1});
  await db.exec(await sql('supabase/plans/verify-operational-mapping.sql'));
  await db.exec(await sql('supabase/plans/school-record-operations.sql'));
  const refs = (await db.query(`select s.id school, t.id term, c.id class
    from ecole_school.schools s join ecole_school.terms t on t.school_id=s.id
    join ecole_school.classes c on c.school_id=s.id where t.source_key='t1' and c.source_key='G1'`)).rows[0];
  const created = (await db.query('select ecole_school.save_enrollment($1,$2,$3,$4) id',
    [refs.school,refs.term,refs.class,JSON.stringify({name:'Test pupil',admNo:'T9'})])).rows[0].id;
  await db.query('select ecole_school.save_enrollment($1,$2,$3,$4,null,$5)',
    [refs.school,refs.term,refs.class,JSON.stringify({name:'Edited pupil',admNo:'T9'}),created]);
  await db.query('select ecole_school.save_score($1,$2,$3,$4)',[created,'MATH','cat1',82]);
  await db.query('select ecole_school.save_attendance($1,$2,$3)',[created,'2026-01-15','late']);
  await db.query('select ecole_school.save_teacher($1,$2)',[refs.school,JSON.stringify({name:'Test teacher'})]);
  const saved = (await db.query(`select s.name,sc.value,a.status from ecole_school.enrollments e
    join ecole_school.students s on s.id=e.student_id
    join ecole_school.scores sc on sc.enrollment_id=e.id
    join ecole_school.attendance_records a on a.enrollment_id=e.id where e.id=$1`,[created])).rows[0];
  assert.equal(saved.name,'Edited pupil');
  assert.equal(Number(saved.value),82);
  assert.equal(saved.status,'late');
  await assert.rejects(db.query('select ecole_school.save_attendance($1,$2,$3)',
    [created,'2026-01-15','invalid']));
  console.log('Operational mapping passed synthetic PostgreSQL tests.', counts);
} finally {
  await db.close();
}
