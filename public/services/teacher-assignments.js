async function teacherAssignmentsFor(teacherName){
  const [subjectAllocations, classTeachers, overallClassTeachers] = await Promise.all([
    DB.get('subjectAllocations', {}), DB.get('classTeachers', {}), DB.get('overallClassTeachers', {})
  ]);
  const subjects = new Set(), classes = new Set();
  Object.entries(subjectAllocations).forEach(([key, name])=>{ if(name===teacherName){ const [ck,su]=key.split('::'); subjects.add(subjName(su)); classes.add(CLASS_LABEL[ck]?CLASS_LABEL[ck].replace(/&mdash;/g,'-'):ck); } });
  Object.entries(classTeachers).forEach(([ck, name])=>{ if(name===teacherName) classes.add(CLASS_LABEL[ck]?CLASS_LABEL[ck].replace(/&mdash;/g,'-'):ck); });
  Object.entries(overallClassTeachers).forEach(([g, name])=>{ if(name===teacherName) classes.add(CLASS_LABEL[g]?CLASS_LABEL[g].replace(/&mdash;/g,'-'):g); });
  return { subjects: Array.from(subjects), classes: Array.from(classes) };
}
