const assert = require('node:assert/strict');
const { createSupabaseSchoolRepository } = require('../lib/supabase/school-repository.js');

async function main() {
  const calls = [];
  const sample = Array.from({length: 251}, (_, i) => ({id: String(i)}));
  const client = {
    schema(name) {
      assert.equal(name, 'ecole_school');
      return {
        from(table) {
          const query = {
            select(columns) { calls.push(['select', table, columns]); return this; },
            eq(column, value) { calls.push(['eq', column, value]); return this; },
            order(column) { calls.push(['order', column]); return this; },
            async range(start, end) { return {data: sample.slice(start, end + 1), error:null}; }
          };
          return query;
        },
        async rpc(name, args) {
          calls.push(['rpc',name,args]);
          return name === 'save_score' ? {data:null,error:{message:'sample failure'}}
            : {data:'saved-id',error:null};
        }
      };
    }
  };
  const repo = createSupabaseSchoolRepository(client);
  assert.equal((await repo.listTeachers('school')).length,251);
  assert.equal((await repo.listRoster('term','class')).length,251);
  assert.equal(await repo.saveEnrollment({schoolId:'school',termId:'term',classId:'class',
    data:{name:'Sample'}}),'saved-id');
  assert.deepEqual(calls.at(-1),['rpc','save_enrollment',{
    p_school_id:'school',p_term_id:'term',p_class_id:'class',p_data:{name:'Sample'},
    p_student_id:null,p_enrollment_id:null
  }]);
  await assert.rejects(repo.saveScore({enrollmentId:'e',subjectKey:'M',assessmentKey:'T',value:80}),
    /sample failure/);
  assert.throws(() => repo.listRoster('', 'class'), /required/);
  console.log('School repository tests passed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
