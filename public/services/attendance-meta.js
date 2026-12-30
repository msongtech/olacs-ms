/* Shared audit metadata for the existing daily attendance register records. */
function updateAttendanceRegisterMeta(previous, {actorName,actorUid,markedCount,totalCount,period='Daily'}){
  const old = previous && typeof previous === 'object' ? previous : {};
  const now = new Date().toISOString();
  const actor = actorName || '';
  return Object.assign({}, old, {
    createdBy:old.createdBy || actor,
    createdByUid:old.createdByUid || actorUid || '',
    createdAt:old.createdAt || now,
    updatedBy:actor,
    updatedByUid:actorUid || '',
    updatedAt:now,
    saveCount:(Number(old.saveCount)||0)+1,
    period,
    markedCount,
    totalCount,
    complete:markedCount>=totalCount
  });
}
