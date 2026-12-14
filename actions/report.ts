'use server'

import { z } from 'zod'

import db from '@/lib/db'
import { logger } from '@/lib/logger'
import { action, authenticationMiddleware } from '@/lib/safe-action'
import { Prisma } from '@/prisma/generated/client'
import { ReportType } from '@/prisma/generated/enums'
import { DataTableParams, dataTableParamsSchema } from '@/schema/data-table'
import { buildColumnFiltersWhere, buildGlobalFilterWhere, buildOrderBy, getDataTableParams } from '@/lib/data-table'
import { PModels } from '@/types/prisma'
import { paramsSchema } from '@/schema/common'
import { reportFormSchema, reportModuleSchema } from '@/schema/report'
import { ReportModuleKey } from '@/constants/report'
import { SUPER_USER_ROLE_KEY } from '@/constants/role'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { withShowDeletedAllowed } from '@/lib/authorization'

//* every column but data, a report file can be large
const COMMON_REPORT_LIST_SELECT = {
  id: true,
  code: true,
  title: true,
  fileName: true,
  description: true,
  type: true,
  moduleKey: true,
  isDefault: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  createdBy: true,
  updatedBy: true,
  deletedBy: true
} satisfies Prisma.ReportSelect

export type ReportListItem = Prisma.ReportGetPayload<{ select: typeof COMMON_REPORT_LIST_SELECT }>

type ReportViewer = { roleCode?: number | null; roleKey?: string | null }

//* the reports a role may open, every one for the super user
function viewableReportsWhere(user: ReportViewer, moduleKey?: ReportModuleKey): Prisma.ReportWhereInput {
  return {
    deletedAt: null,
    isActive: true,
    ...(moduleKey && { moduleKey }),
    ...(user.roleKey !== SUPER_USER_ROLE_KEY && { roleReports: { some: { roleCode: user.roleCode ?? -1 } } })
  }
}

export async function getReports(): Promise<ReportListItem[]> {
  try {
    return await db.report.findMany({
      where: { deletedAt: null },
      select: COMMON_REPORT_LIST_SELECT,
      orderBy: [{ moduleKey: 'asc' }, { title: 'asc' }]
    })
  } catch (err: any) {
    logger.error(err, '[GET_REPORTS_ERROR]:')
    return []
  }
}

export const getReportsClient = action.use(authenticationMiddleware).action(async () => getReports())

export async function getReportByCode(code?: number | null) {
  if (!code) return null

  try {
    return await db.report.findUnique({ where: { code, deletedAt: null } })
  } catch (err: any) {
    logger.error(err, '[GET_REPORT_BY_CODE_ERROR]:')
    return null
  }
}

export async function getViewableReports(user: ReportViewer | null, moduleKey: ReportModuleKey): Promise<ReportListItem[]> {
  if (!user?.roleKey) return []

  try {
    return await db.report.findMany({
      where: viewableReportsWhere(user, moduleKey),
      select: COMMON_REPORT_LIST_SELECT,
      orderBy: [{ isDefault: 'desc' }, { title: 'asc' }]
    })
  } catch (err: any) {
    logger.error(err, '[GET_VIEWABLE_REPORTS_ERROR]:')
    return []
  }
}

export const getViewableReportsClient = action
  .use(authenticationMiddleware)
  .inputSchema(reportModuleSchema)
  .action(async ({ ctx, parsedInput }) => getViewableReports(ctx, parsedInput.moduleKey))

//* one report's file, only when the role may open it
export const getViewableReportDataClient = action
  .use(authenticationMiddleware)
  .inputSchema(z.object({ code: z.coerce.number() }))
  .action(async ({ ctx, parsedInput }) => {
    try {
      return await db.report.findFirst({
        where: { code: parsedInput.code, ...viewableReportsWhere(ctx) },
        select: { code: true, data: true, type: true, moduleKey: true }
      })
    } catch (err: any) {
      logger.error(err, '[GET_VIEWABLE_REPORT_DATA_ERROR]:')
      return null
    }
  })

export async function getDataTableReportsSvr(params: DataTableParams) {
  const { perPage, offset, globalFilter, sorting, columnFilters, isExport, isShowDeleted } = getDataTableParams(params)

  const modelName: keyof PModels = 'Report'

  //* initialize where input
  const where: Prisma.ReportWhereInput = { ...(isShowDeleted ? {} : { deletedAt: null }) }

  //* global filter
  if (globalFilter) {
    const filter = buildGlobalFilterWhere<typeof modelName>(globalFilter, {
      stringFields: ['title', 'fileName', 'description'],
      numericFields: ['code']
    })

    Object.assign(where, filter)
  }

  //* column filters
  if (columnFilters.length > 0) {
    const currentFilters = where.AND as Prisma.ReportWhereInput[]

    const filters = buildColumnFiltersWhere<typeof modelName>(columnFilters, {
      stringFields: ['type', 'moduleKey'],
      booleanFields: [{ field: 'isActive' }, { field: 'isDefault' }],
      dateFields: [{ field: 'createdAt' }, { field: 'updatedAt' }]
    })

    where.AND = [...(currentFilters ?? []), ...filters]
  }

  //* initialize order input
  const orderBy: Prisma.ReportOrderByWithRelationInput[] = buildOrderBy<typeof modelName>(sorting)

  try {
    const [data, rowCount] = await db.$transaction([
      db.report.findMany({ where, ...(isExport ? {} : { skip: offset, take: perPage }), orderBy, select: COMMON_REPORT_LIST_SELECT }),
      db.report.count({ where })
    ])

    return { data, rowCount }
  } catch (err: any) {
    logger.error(err, '[GET_DATA_TABLE_REPORTS_ERROR]:')
    return { data: [], rowCount: 0 }
  }
}

export const getDataTableReportsSvrClient = action
  .use(authenticationMiddleware)
  .inputSchema(dataTableParamsSchema)
  .action(async ({ ctx, parsedInput }) => getDataTableReportsSvr(withShowDeletedAllowed(ctx.ability, PERMISSIONS_CODES.REPORTS, parsedInput)))

//* one default per module and type, the report viewer opens a dashboard and a paginated report
async function clearOtherDefaults(tx: Prisma.TransactionClient, report: { moduleKey: string; type: ReportType; code: number }) {
  await tx.report.updateMany({
    where: { moduleKey: report.moduleKey, type: report.type, isDefault: true, code: { not: report.code } },
    data: { isDefault: false }
  })
}

export const upsertReport = action
  .use(authenticationMiddleware)
  .inputSchema(reportFormSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { code, ...data } = parsedInput
    const { userCode, ability } = ctx
    const actionTag = 'UPSERT_REPORT'
    const isCreate = !code || code === -1

    const requiredAction = isCreate ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT
    if (!ability?.can(requiredAction, PERMISSIONS_CODES.REPORTS)) {
      return { error: true, status: 403, message: 'You are not allowed to save reports!', action: actionTag }
    }

    //* an inactive report can't be a page's default
    const isDefault = data.isDefault && data.isActive

    try {
      //* check if existing
      const existing = await db.report.findFirst({ where: { fileName: data.fileName, ...(!isCreate && { code: { not: code } }) } })

      if (existing) {
        return {
          error: true,
          status: 409,
          message: 'File name already exists!',
          action: actionTag,
          paths: [{ field: 'fileName', message: 'File name already exists' }]
        }
      }

      if (!isCreate) {
        const current = await db.report.findUnique({ where: { code, deletedAt: null } })
        if (!current) return { error: true, status: 404, message: 'Report not found!', action: actionTag }
      }

      const report = await db.$transaction(async (tx) => {
        const saved = isCreate
          ? await tx.report.create({ data: { ...data, isDefault, createdBy: userCode, updatedBy: userCode } })
          : await tx.report.update({ where: { code }, data: { ...data, isDefault, updatedBy: userCode } })

        if (saved.isDefault) await clearOtherDefaults(tx, saved)

        return saved
      })

      return {
        status: 200,
        message: isCreate ? 'Report created successfully!' : 'Report updated successfully!',
        action: actionTag,
        data: { report: { code: report.code } }
      }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)
      return { error: true, status: 500, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })

export const markReportAsDefault = action
  .use(authenticationMiddleware)
  .inputSchema(paramsSchema)
  .action(async ({ ctx, parsedInput }) => {
    const actionTag = 'MARK_REPORT_AS_DEFAULT'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.EDIT, PERMISSIONS_CODES.REPORTS)) {
      return { error: true, status: 403, message: 'You are not allowed to edit reports!', action: actionTag }
    }

    try {
      const report = await db.report.findUnique({ where: { code: parsedInput.code } })

      if (!report) return { error: true, status: 404, message: 'Report not found!', action: actionTag }

      if (!report.isActive || report.deletedAt) {
        return { error: true, status: 400, message: 'Only an active report can be the default.', action: actionTag }
      }

      await db.$transaction(async (tx) => {
        await tx.report.update({ where: { code: report.code }, data: { isDefault: true, updatedBy: ctx.userCode } })
        await clearOtherDefaults(tx, report)
      })

      return { status: 200, message: 'Report set as default!', action: actionTag }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)
      return { error: true, status: 500, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })

export const deleteReport = action
  .use(authenticationMiddleware)
  .inputSchema(paramsSchema)
  .action(async ({ ctx, parsedInput }) => {
    const actionTag = 'DELETE_REPORT'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.DELETE, PERMISSIONS_CODES.REPORTS)) {
      return { error: true, status: 403, message: 'You are not allowed to delete reports!', action: actionTag }
    }

    try {
      const report = await db.report.findUnique({ where: { code: parsedInput.code } })

      if (!report) return { error: true, status: 404, message: 'Report not found!', action: actionTag }

      //* a deleted report stops being the default
      await db.report.update({
        where: { code: parsedInput.code },
        data: { isDefault: false, deletedAt: new Date(), deletedBy: ctx.userCode }
      })

      return { status: 200, message: 'Report deleted successfully!', action: actionTag }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)
      return { error: true, status: 500, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })

export const restoreReport = action
  .use(authenticationMiddleware)
  .inputSchema(paramsSchema)
  .action(async ({ ctx, parsedInput }) => {
    const actionTag = 'RESTORE_REPORT'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.RESTORE, PERMISSIONS_CODES.REPORTS)) {
      return { error: true, status: 403, message: 'You are not allowed to restore reports!', action: actionTag }
    }

    try {
      const report = await db.report.findUnique({ where: { code: parsedInput.code } })

      if (!report) return { error: true, status: 404, message: 'Report not found!', action: actionTag }

      await db.report.update({
        where: { code: parsedInput.code },
        data: { deletedAt: null, deletedBy: null, updatedBy: ctx.userCode }
      })

      return { status: 200, message: 'Report restored successfully!', action: actionTag }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)
      return { error: true, status: 500, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })
