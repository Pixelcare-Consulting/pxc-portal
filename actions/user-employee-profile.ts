'use server'

import db from '@/lib/db'
import { action, authenticationMiddleware } from '@/lib/safe-action'
import { logger } from '@/lib/logger'
import { sapFetch, sapFetchAll, sapFetchLookup } from '@/lib/sap/service-layer'
import { buildSapTableQuery, SapTableConfig } from '@/lib/sap/odata'
import { Prisma } from '@/prisma/generated/client'
import { AppAbility } from '@/lib/rbac'
import { EmployeeTableParams, employeeDbCodeSchema, employeeTableParamsSchema } from '@/schema/user-employee-profile'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { SapDepartment, SapEmployee } from '@/types/sap'

//* only the columns the picker shows
const EMPLOYEE_LIST_SELECT = 'EmployeeID,EmployeeCode,FirstName,LastName,Department'

//* active employees with a code only, the picker note says the same
const EMPLOYEE_BASE_FILTER = "EmployeeCode ne null and Active eq 'tYES'"

const SAP_DATABASE_ORDER_BY = [{ order: 'asc' }, { name: 'asc' }] satisfies Prisma.SapDatabaseOrderByWithRelationInput[]

export type EmployeeRow = SapEmployee & { DepartmentName: string | null }

export type EmployeeProfileCompany = { dbCode: string; name: string }

//* every active company, one form row each
export async function getEmployeeProfileCompanies(): Promise<EmployeeProfileCompany[]> {
  try {
    return await db.sapDatabase.findMany({
      where: { isActive: true },
      select: { dbCode: true, name: true },
      orderBy: SAP_DATABASE_ORDER_BY
    })
  } catch (err: any) {
    logger.error(err, '[GET_EMPLOYEE_PROFILE_COMPANIES_ERROR]:')
    return []
  }
}

export const getEmployeeProfileCompaniesClient = action.use(authenticationMiddleware).action(async () => getEmployeeProfileCompanies())

//* only someone who can save a user may browse employees
function canPickEmployee(ability?: AppAbility | null) {
  return (
    !!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.CREATE, PERMISSIONS_CODES.USERS) ||
    !!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.EDIT, PERMISSIONS_CODES.USERS)
  )
}

async function isActiveDatabase(dbCode: string) {
  const database = await db.sapDatabase.findUnique({ where: { dbCode }, select: { isActive: true } })
  return !!database?.isActive
}

//* first problem in the submitted rows, null when every row is fine
export async function findEmployeeProfileRowError(dbCodes: string[]) {
  if (dbCodes.length < 1) return null

  const databases = await db.sapDatabase.findMany({ where: { dbCode: { in: [...new Set(dbCodes)] } }, select: { dbCode: true, name: true, isActive: true } }) // prettier-ignore
  const databaseByCode = new Map(databases.map((database) => [database.dbCode, database]))
  const seen = new Set<string>()

  for (const dbCode of dbCodes) {
    const database = databaseByCode.get(dbCode)

    if (seen.has(dbCode)) return `${database?.name ?? dbCode} is listed twice, reload the page`
    seen.add(dbCode)

    if (!database?.isActive) return `${database?.name ?? dbCode} is no longer active, reload the page`
  }

  return null
}

export async function getEmployeeLookups(dbCode: string): Promise<{ departments: SapDepartment[] }> {
  const departments = await sapFetchLookup(dbCode, 'departments.list', { query: { $select: 'Code,Name', $orderby: 'Name' } })
  return { departments }
}

export const getEmployeeLookupsClient = action
  .use(authenticationMiddleware)
  .inputSchema(employeeDbCodeSchema)
  .action(async ({ ctx, parsedInput }) => {
    if (!canPickEmployee(ctx.ability) || !(await isActiveDatabase(parsedInput.dbCode))) return { departments: [] as SapDepartment[] }
    return getEmployeeLookups(parsedInput.dbCode)
  })

//* the row's own database, not the session's, so any company can be filled from one form
export async function getDataTableEmployeesSvr(params: EmployeeTableParams) {
  try {
    const { dbCode, lookups } = params

    if (!(await isActiveDatabase(dbCode))) throw new Error('This SAP database is no longer active. Reload the page.')

    const config: SapTableConfig = {
      globalColumns: ['EmployeeCode', 'FirstName', 'LastName', 'DepartmentName'],
      matchNothing: 'EmployeeID eq -1', //* an employee id is never negative
      columns: {
        EmployeeCode: { field: 'EmployeeCode', type: 'text' },
        FirstName: { field: 'FirstName', type: 'text' },
        LastName: { field: 'LastName', type: 'text' },
        DepartmentName: { field: 'Department', type: 'enum', options: lookups.departments.map((d) => ({ value: d.Code, label: d.Name })) }
      },
      //* department would sort by its number, so it is left out
      sortFields: { EmployeeCode: 'EmployeeCode', FirstName: 'FirstName', LastName: 'LastName' }
    }

    const { $top, $skip, ...query } = buildSapTableQuery(params, config)
    const $filter = query.$filter ? `${EMPLOYEE_BASE_FILTER} and (${query.$filter})` : EMPLOYEE_BASE_FILTER
    const listQuery = { ...query, $filter, $select: EMPLOYEE_LIST_SELECT, $orderby: query.$orderby ?? 'EmployeeCode' }

    //* a page comes back as { value }, unwrapped so both branches give a plain row array
    const listRequest = params.isExport
      ? sapFetchAll(dbCode, 'employees.list', { query: listQuery })
      : sapFetch(dbCode, 'employees.list', { query: { ...listQuery, $top, $skip } }).then((r) => (r.ok ? { ...r, data: r.data.value } : r))

    const [list, count] = await Promise.all([listRequest, sapFetch(dbCode, 'employees.count', { query: { $filter } })])

    if (!list.ok) throw new Error(list.message)

    const departmentNames = new Map(lookups.departments.map((d) => [d.Code, d.Name]))

    const data: EmployeeRow[] = list.data.map((row) => ({
      ...row,
      DepartmentName: row.Department !== null && row.Department !== undefined ? (departmentNames.get(row.Department) ?? null) : null
    }))

    return { data, rowCount: count.ok ? Number(count.data) : data.length, error: null as string | null }
  } catch (err: any) {
    logger.error(err, '[GET_DATA_TABLE_EMPLOYEES_ERROR]:')
    //* the picker shows this instead of a silent empty list
    return { data: [] as EmployeeRow[], rowCount: 0, error: err instanceof Error ? err.message : 'Could not load employees from SAP.' }
  }
}

export const getDataTableEmployeesSvrClient = action
  .use(authenticationMiddleware)
  .inputSchema(employeeTableParamsSchema)
  .action(async ({ ctx, parsedInput }) => {
    if (!canPickEmployee(ctx.ability)) return { data: [] as EmployeeRow[], rowCount: 0, error: 'You are not allowed to do this!' }
    return getDataTableEmployeesSvr(parsedInput)
  })
