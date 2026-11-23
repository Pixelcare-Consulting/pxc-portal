# User Employee Profile

## Why

A user needs a link to an SAP B1 employee (`EmployeesInfo.EmployeeCode`, e.g. `23-005`). Employees live in each company database, so the link is stored per database. This copies omega-iris's `UserBpProfile`.

## Goals

- Optional employee code per user, one per SAP database.
- An "Employee Profile" section on the user form: a table with one row per company (company, database, employee).
- The employee field opens a picker modal, the same as the PO field in omega-iris-v3's inbound step. It shows a live, server-side SAP table: Employee Code, First Name, Last Name, Department.

## Non-goals

- No local mirror of SAP employees, no sync job.
- Nothing uses the code yet beyond showing it.

## Approaches

1. Code only, names looked up live on view. Rejected: SAP calls queue per DB, so lists get slow.
2. **Code plus a name snapshot (picked).** Saves the employee name when picked, so the view page and list need no SAP calls. The name refreshes on the next save.
3. Only the current DB's field. Rejected: an admin would have to switch databases to fill the others.

## Design

- **Model** `UserEmployeeProfile`: `id`, `userCode` (FK to `User.code`, cascade), `dbCode` (FK to `SapDatabase.dbCode`, cascade), `employeeCode`, `employeeName`, plus `createdAt/updatedAt/createdBy/updatedBy`. `@@unique([userCode, dbCode])`. No `deletedAt`; clearing the field deletes the row, like omega-iris.
- **Companies listed:** every active `SapDatabase`, ordered by `order` then `name`, same as omega-iris. The session's current DB gets an "Active" badge.
- **SAP:** add `employees.list`, `employees.count`, `departments.list` to `lib/sap/endpoints.ts` and their types to `types/sap.ts`. `getDataTableEmployeesSvr(dbCode, params)` takes the `dbCode` of the row being picked, not the session DB. It filters `EmployeeCode ne null`, and departments are mapped to names through a lookup (like BP groups). Global search covers code, first name, last name, and department.
- **Form:** `employeeProfiles: { dbCode, employeeCode, employeeName }[]` in `userFormSchema`. The rows are built from the company list merged with the saved profiles. The field is a button showing `Name (Code)` with a clear (x) button.
- **Save:** inside `upsertUser`'s transaction, upsert rows that have a code and delete rows without one. Every submitted `dbCode` is checked to be an active `SapDatabase`.
- **View page:** shows each company's employee in the overview tab.
- **Permission:** the picker action uses `authenticationMiddleware` plus a `users` create/edit ability check. No new permission code.

## Left to the builder

- File and component names follow the repo conventions (`employee-profile-section.tsx`, `employee-picker-modal.tsx`).
