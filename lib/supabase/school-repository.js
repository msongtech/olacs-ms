/* Relational school data operations. Supply the application's Supabase client.
   This module does not initialize or change the running application. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.createSupabaseSchoolRepository = factory().createSupabaseSchoolRepository;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function createSupabaseSchoolRepository(client) {
    if (!client || typeof client.schema !== 'function') {
      throw new Error('A configured Supabase client is required.');
    }
    const db = client.schema('ecole_school');
    async function rows(build) {
      const result = [];
      const pageSize = 250;
      for (let start = 0; ; start += pageSize) {
        const { data, error } = await build().range(start, start + pageSize - 1);
        if (error) throw new Error('Could not load school records: ' + error.message);
        if (!Array.isArray(data)) throw new Error('Unexpected school records response.');
        result.push(...data);
        if (data.length < pageSize) return result;
      }
    }
    async function call(name, args) {
      const { data, error } = await db.rpc(name, args);
      if (error) throw new Error('Could not save school records: ' + error.message);
      if (typeof data !== 'string' || !data) throw new Error('Unexpected save response.');
      return data;
    }
    function listSchoolRows(table, schoolId) {
      if (!schoolId) throw new Error('School is required.');
      return rows(() => db.from(table).select('*').eq('school_id', schoolId).order('id'));
    }
    function listSchools() {
      return rows(() => db.from('schools').select('id,name').order('id'));
    }
    function listRoster(termId, classId) {
      if (!termId || !classId) throw new Error('Term and class are required.');
      return rows(() => db.from('enrollments')
        .select('id,student_id,term_id,class_id,section,source_row_index,source_data,students(id,name,admission_number)')
        .eq('term_id', termId).eq('class_id', classId).order('id'));
    }
    function listScores(enrollmentId) {
      if (!enrollmentId) throw new Error('Enrollment is required.');
      return rows(() => db.from('scores')
        .select('assessment_id,enrollment_id,value,source_value,assessments(id,source_key,subjects(id,source_key))')
        .eq('enrollment_id', enrollmentId).order('assessment_id'));
    }
    function listAttendance(enrollmentId) {
      if (!enrollmentId) throw new Error('Enrollment is required.');
      return rows(() => db.from('attendance_records')
        .select('session_id,enrollment_id,status,attendance_sessions(id,session_date)')
        .eq('enrollment_id', enrollmentId).order('session_id'));
    }
    return {
      listSchools,
      listTerms: id => listSchoolRows('terms', id),
      listClasses: id => listSchoolRows('classes', id),
      listTeachers: id => listSchoolRows('teachers', id),
      listSubjects: id => listSchoolRows('subjects', id),
      listRoster, listScores, listAttendance,
      saveEnrollment: ({ schoolId, termId, classId, data, studentId = null, enrollmentId = null }) =>
        call('save_enrollment', { p_school_id: schoolId, p_term_id: termId, p_class_id: classId,
          p_data: data, p_student_id: studentId, p_enrollment_id: enrollmentId }),
      saveTeacher: ({ schoolId, data, teacherId = null }) =>
        call('save_teacher', { p_school_id: schoolId, p_data: data, p_teacher_id: teacherId }),
      saveScore: ({ enrollmentId, subjectKey, assessmentKey, value }) =>
        call('save_score', { p_enrollment_id: enrollmentId, p_subject_key: subjectKey,
          p_assessment_key: assessmentKey, p_value: value }),
      saveAttendance: ({ enrollmentId, date, status }) =>
        call('save_attendance', { p_enrollment_id: enrollmentId, p_date: date, p_status: status })
    };
  }
  return { createSupabaseSchoolRepository };
});
