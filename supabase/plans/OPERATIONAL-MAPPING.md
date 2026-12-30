# Operational school mapping

The mapping and record operations were applied to the connected ecole-ms
project. See [integration status](../INTEGRATION_STATUS.md) for verified counts
and remaining work. The SQL expects the existing `ecole_import` staging tables
and PostgreSQL 16 or later.

## Mapping scope

| Staging source | Destination |
| --- | --- |
| Snapshot school name and terms | Schools, academic years, terms |
| Classes and student rows | Classes, students, enrollments, guardians |
| Staff entries | Teachers |
| Class subjects and score keys | Subjects, class subjects, assessments, scores |
| Named teacher allocation entries | Assignments where the teacher name resolves uniquely |
| Attendance groups | Sessions and marks linked to original roll indices |
| School settings | Settings |
| Finance transaction arrays, payroll history, inventory stock and fixed assets | Separate tables retaining original row data |
| Report and log arrays | Reports and logs retaining original row data |

An admission number is used to link a pupil across terms only when it occurs
once per term and has a consistent nonempty name. Other rows receive separate
identities for review. Each snapshot creates a separate school scope. These
identifiers are intended for a single initial import.

The copy preserves nonnumeric score values in `source_value`. Attendance marks
with unknown statuses, invalid dates or missing roll indices are omitted and
counted in the verification output. Teacher allocations with ambiguous names
or unmatched classes or subjects are skipped. Finance rows retain their
original fields for accounting reconciliation. Other legacy keys remain in
the staging snapshot.

## Review and execution

These steps describe the initial setup. The connected project already has the
mapped snapshot. Use a disposable database when repeating the setup.

1. Review the SQL against a disposable copy of the staging data first.
2. Execute `operational-school-mapping.sql` in that environment to create the
   model and copy procedure. This step creates no school records.
3. Select the intended snapshot from `ecole_import.snapshots` and call
   `ecole_school.copy_snapshot('<snapshot sha256>')` with its actual hash.
   The procedure runs in the caller's transaction. Existing rows are preserved
   on conflicts. Repeating the copy assumes unchanged staging data.
4. Run `verify-operational-mapping.sql`. Compare staged and mapped enrollment,
   teacher and score counts. Review unmatched identities, attendance marks,
   assignments and the original finance records before using the data.

The existing application bridge reads legacy entries, so it does not yet read
these relational tables. Module integration and persistence testing remain
separate work. No frontend deployment is included.
