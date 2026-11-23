# User Employee Profile Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Link each user to an SAP B1 employee (`EmployeeCode`) per active SAP database, picked from a live SAP table in a modal.

**Architecture:** A new `UserEmployeeProfile` table (user + database + code + name snapshot) is saved inside `upsertUser`'s transaction. The user form gets an "Employee Profile" section with one row per active `SapDatabase`. Each row's field opens a picker modal that pages `EmployeesInfo` live from that row's database through `sapFetch`.

**Tech Stack:** Prisma 7, next-safe-action, SAP Service Layer (`lib/sap/*`), TanStack Table (`useDataTableServer`), react-hook-form + Zod v4.

**Spec:** `docs/superpowers/specs/2026-11-23-user-employee-profile-design.md`

## Global Constraints

- Employee code is optional; an empty row deletes that database's profile.
- Only active `SapDatabase` rows are listed and accepted on save, ordered `order asc, name asc`.
- SAP field is `EmployeesInfo.EmployeeCode` (string). Picker columns: Employee Code, First Name, Last Name, Department (name, not number).
- Picker lists only employees with a non-null `EmployeeCode` and `Active eq 'tYES'` (my call: an inactive employee should not be linked).
- No test runner. Verification = `pnpm lint`, `pnpm build`, driving `/users/add`, `/users/[code]`, `/users/[code]/view`.
- Comments follow the concise-comments skill. Icons via `@/components/icons`. Prettier via `pnpm format`.
- Never run `pnpm db:seed` / `db:reset`.

## Review Focus

- A user saved before this feature (no profiles) opens in edit with every row empty, and saves without error.
- A database deactivated after a profile was saved: its row is not shown, not submitted, and its saved profile is left untouched.
- Picking in database B while the session is on database A queries B (the picker action uses the row's `dbCode`, not `ctx`).
- A forged `dbCode` that is inactive or unknown is rejected by both the picker action and `upsertUser`.
- SAP down: the picker shows a toast error, not an empty table; the form still saves the other fields.

---

### Task 1: Model and SAP endpoints

**Files:**
- Modify: `prisma/schema.prisma` (add model, back-relations on `User` and `SapDatabase`)
- Modify: `types/sap.ts`, `lib/sap/endpoints.ts`

**Interfaces:**
- Produces: `db.userEmployeeProfile`, unique key `userCode_dbCode`; `SapEmployee`, `SapDepartment` types; endpoint keys `'employees.list'`, `'employees.count'`, `'departments.list'`.

- [ ] **Step 1:** Add the model.

```prisma
model UserEmployeeProfile {
    id           String @id @default(cuid())
    userCode     Int
    dbCode       String
    employeeCode String //* sap EmployeesInfo.EmployeeCode
    employeeName String //* name when picked, so views skip sap

    createdAt DateTime @default(now())
    updatedAt DateTime @default(now()) @updatedAt
    createdBy Int?
    updatedBy Int?

    user        User        @relation(fields: [userCode], references: [code], onUpdate: Cascade, onDelete: Cascade)
    sapDatabase SapDatabase @relation(fields: [dbCode], references: [dbCode], onUpdate: Cascade, onDelete: Cascade)

    @@unique([userCode, dbCode])
    @@index([dbCode])
}
```

Add `employeeProfiles UserEmployeeProfile[]` to `User` and `userEmployeeProfiles UserEmployeeProfile[]` to `SapDatabase`.

- [ ] **Step 2:** Run `pnpm db:push`. Expected: "Your database is now in sync" and the client regenerates.
- [ ] **Step 3:** In `types/sap.ts` add `SapEmployee = { EmployeeID: number; EmployeeCode: string | null; FirstName: string | null; LastName: string | null; Department: number | null; Active: SapYesNo }` and `SapDepartment = { Code: number; Name: string; Description: string | null }`.
- [ ] **Step 4:** In `SAP_ENDPOINTS` add `'employees.list'` (GET `EmployeesInfo`, `SapCollection<SapEmployee>`), `'employees.count'` (GET `EmployeesInfo/$count`, `number`), and `'departments.list'` (GET `Departments`, `SapCollection<SapDepartment>`, `NO_PAGING` header, under lookups).
- [ ] **Step 5:** `pnpm lint`, expect no errors. Commit `feat(users): add user employee profile model and sap employee endpoints`.

### Task 2: Server actions

**Files:**
- Create: `actions/user-employee-profile.ts`, `schema/user-employee-profile.ts`, `hooks/safe-actions/user-employee-profile.ts`
- Modify: `schema/user.ts`, `actions/user.ts`

**Interfaces:**
- Consumes: Task 1 types and endpoint keys.
- Produces:
  - `employeeProfileRowSchema = z.object({ dbCode: z.string().min(1), employeeCode: z.string().trim().nullish(), employeeName: z.string().trim().nullish() })`, type `EmployeeProfileRow`.
  - `employeeTableParamsSchema = dataTableParamsSchema.extend({ dbCode: z.string().min(1), lookups: z.object({ departments: z.array(z.object({ Code: z.number(), Name: z.string() })) }) })`, type `EmployeeTableParams`.
  - `userFormSchema` gains `employeeProfiles: z.array(employeeProfileRowSchema).default([])`.
  - `getEmployeeProfileCompanies(): Promise<{ dbCode: string; name: string }[]>`, plus `getEmployeeProfileCompaniesClient` (auth only).
  - `getEmployeeLookupsClient({ dbCode })` → `{ departments: SapDepartment[] }` via `sapFetchLookup`.
  - `getDataTableEmployeesSvr(params: EmployeeTableParams)` → `{ data: EmployeeRow[]; rowCount: number; error: string | null }`, where `EmployeeRow = SapEmployee & { DepartmentName: string | null }`, plus `getDataTableEmployeesSvrClient`.
  - `getUserByCode` result gains `employeeProfiles: { dbCode, employeeCode, employeeName, sapDatabase: { name } }[]`.
  - Hooks: `useEmployeeProfileCompanies()`, `useEmployeeLookups(dbCode: string | null)`, `useDataTableEmployeesSvr(params, hook, deps)` shaped like `useDataTableBusinessPartnersSvr`.

- [ ] **Step 1:** `getEmployeeProfileCompanies` returns active `SapDatabase` rows (`dbCode`, `name`), ordered `[{ order: 'asc' }, { name: 'asc' }]`.
- [ ] **Step 2:** `getEmployeeLookupsClient` and `getDataTableEmployeesSvrClient` use `authenticationMiddleware` (not `tenantMiddleware`). They return 403 when `ctx.ability` can neither `create` nor `edit` `PERMISSIONS_CODES.USERS`, and an error when `dbCode` is not an active `SapDatabase`.
- [ ] **Step 3:** `getDataTableEmployeesSvr` mirrors `getDataTableBusinessPartnersSvr`. Use `$select: 'EmployeeID,EmployeeCode,FirstName,LastName,Department'`. The base filter `EmployeeCode ne null and Active eq 'tYES'` is and-ed with `buildSapTableQuery`'s `$filter` on both list and count. `SapTableConfig`: text columns `EmployeeCode`, `FirstName`, `LastName`; enum `DepartmentName` → field `Department` with the department options; `globalColumns` covers all four; `sortFields` covers the three text ones; `matchNothing: 'EmployeeID eq -1'`; default `$orderby: 'EmployeeCode'`. Map `DepartmentName` from the lookups. On failure, return the error string as BP does.
- [ ] **Step 4:** In `upsertUser`, before any transaction, check that every submitted `dbCode` is an active `SapDatabase` and appears once. Otherwise return `{ status: 400, error: true, message: '<name or dbCode> is no longer active, reload the page', action: 'UPSERT_USER' }`. Then, inside both the create and update `$transaction`, after the user write, handle each row: when `employeeCode` is set, upsert on `userCode_dbCode` with `employeeCode`, `employeeName`, `createdBy/updatedBy: ctx.userCode`; when it is empty, `deleteMany({ userCode, dbCode })`. Remove `employeeProfiles` from the `...data` spread passed to `tx.user.*`.
- [ ] **Step 5:** `getUserByCode` includes `employeeProfiles: { select: { dbCode, employeeCode, employeeName, sapDatabase: { select: { name: true } } } }`. Keep `COMMON_USER_INCLUDE` unchanged for lists.
- [ ] **Step 6:** `pnpm lint` and `pnpm build`, both clean. Commit `feat(users): add employee profile actions and save`.

### Task 3: Picker modal and form section

**Files:**
- Create: `app/(protected)/users/_components/employee-picker-modal.tsx`, `app/(protected)/users/_components/employee-profile-section.tsx`
- Modify: `app/(protected)/users/_components/user-form.tsx`

**Interfaces:**
- Consumes: Task 2 hooks and `EmployeeRow`.
- Produces: `EmployeePickerModal({ isOpen, dbCode, dbName, selectedEmployeeCode, onSelect(row: EmployeeRow), onClose })` and `EmployeeProfileSection({ companies, isLoading })`.

- [ ] **Step 1:** `EmployeePickerModal` copies omega-iris-v3 `purchase-order-picker-modal.tsx`: `Modal` size `full`, title `Select Employee`, description `Employees in <dbName>.`, `SapLiveBadge`, global search, refresh, server table. Columns are Employee Code, First Name, Last Name, Department, plus a pinned-right Select/Selected button. It loads `useEmployeeLookups(dbCode)` and runs the table only once the lookups arrive and the modal is open. `getRowId` uses `EmployeeID`. A list error shows a toast.
- [ ] **Step 2:** `EmployeeProfileSection` copies omega-iris `bp-profile-section.tsx` with shadcn styling. It is a bordered table with columns Company (plus an "Active" badge when `dbCode` is the session's database, read the same way `components/sap-database-switcher.tsx` does), Database, and Employee. The Employee cell is the omega-iris-v3 `inbound-po-step.tsx` button: search icon, then `employeeName (employeeCode)` or placeholder `Select employee`, with a clear `Icons.x` button. Selecting sets `employeeProfiles.<i>.employeeCode` and `.employeeName` (`${FirstName} ${LastName}` trimmed), `shouldDirty: true`. Clearing sets both to `''`. It renders "Loading companies…" or "No active companies" in those states. One modal instance, tracking which row index is open.
- [ ] **Step 3:** In `user-form.tsx`, call `useEmployeeProfileCompanies()`. In `defaultValues` and `values`, build `employeeProfiles` as one row per company, filled from `user.employeeProfiles` by `dbCode`. Add a section after Settings: `Separator`, `ReadOnlyFieldHeader title='Employee Profile' description='SAP employee linked to this user, per company'`, then `<EmployeeProfileSection />`. Save & New's reset must keep the rows (rebuilt empty).
- [ ] **Step 4:** `pnpm lint`, `pnpm build`. Drive `/users/add` and an existing user: open the picker per company, search by name and department, select, clear, save, and reload to confirm the values persist and that clearing deletes the row. Commit `feat(users): add employee profile section with sap employee picker`.

### Task 4: View page

**Files:**
- Modify: `app/(protected)/users/[code]/view/_components/tabs/user-overview-tab.tsx`

- [ ] **Step 1:** Before Record Meta Data, add an "Employee Profile" header and one `ReadOnlyField` per saved profile, titled with `sapDatabase.name` and valued `employeeName (employeeCode)` with `Copy` on the code. With no profiles, show one `ReadOnlyField` titled `Employee` with an empty value.
- [ ] **Step 2:** `pnpm lint`, `pnpm build`, and drive `/users/[code]/view`. Commit `feat(users): show employee profiles on user view`.
