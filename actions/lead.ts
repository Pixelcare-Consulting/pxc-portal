'use server'

import { action, authenticationMiddleware, tenantMiddleware } from '@/lib/safe-action'
import db from '@/lib/db'
import { logger } from '@/lib/logger'
import { Prisma } from '@/prisma/generated/client'
import { PModels } from '@/types/prisma'
import { DataTableParams, dataTableParamsSchema } from '@/schema/data-table'
import { buildColumnFiltersWhere, buildGlobalFilterWhere, buildOrderBy, getDataTableParams } from '@/lib/data-table'
import { convertLeadFormSchema, leadCodeSchema, leadFormSchema } from '@/schema/lead'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { LEAD_SAP_TRANSACTION_TIMEOUT, LEAD_STAGE_CODES } from '@/constants/lead'
import { sapFetch } from '@/lib/sap/service-layer'
import { createSapLead, SapCallError, undoSapLead } from '@/lib/sap/business-partner'
import { toSapFailure } from '@/lib/sap/utils'
import { splitSapStatusFilter, toConvertLeadBody } from '@/lib/lead'
import { KanbanBoardParams, kanbanBoardParamsSchema, KanbanColumnParams, kanbanColumnParamsSchema } from '@/schema/kanban'
import { getKanbanCursorWhere, KANBAN_ORDER_BY, KANBAN_TAKE, toKanbanPage, toKanbanStages } from '@/lib/kanban-server'
import { KanbanColumn, KanbanPage } from '@/types/kanban'
import { withShowDeletedAllowed } from '@/lib/authorization'

const USER_SUMMARY_SELECT = { code: true, name: true, isActive: true, deletedAt: true } satisfies Prisma.UserSelect

const COMMON_LEAD_INCLUDE = {
  stage: true,
  industry: true,
  source: true,
  priority: true,
  preferredContactMethod: true,
  handledBy: { select: USER_SUMMARY_SELECT }
} satisfies Prisma.LeadInclude

export type LeadWithInclude = Prisma.LeadGetPayload<{ include: typeof COMMON_LEAD_INCLUDE }>

//* the lead was converted between the read and the write
class LeadConvertedError extends Error {}

//* the lead was converted or got its sap code between the read and the write
class LeadChangedError extends Error {}

type LeadReferences = { stageCode: string; industryCode?: string | null; sourceCode?: string | null; priorityCode?: string | null; preferredContactMethodCode?: string | null } // prettier-ignore

//* checked before sap is called, a bad code would otherwise fail after the sap lead exists
async function findMissingLeadReference(refs: LeadReferences) {
  const checks = [
    { field: 'stageCode', code: refs.stageCode, find: (code: string) => db.refLeadStage.findUnique({ where: { code } }) },
    { field: 'industryCode', code: refs.industryCode, find: (code: string) => db.refIndustry.findUnique({ where: { code } }) },
    { field: 'sourceCode', code: refs.sourceCode, find: (code: string) => db.refSource.findUnique({ where: { code } }) },
    { field: 'priorityCode', code: refs.priorityCode, find: (code: string) => db.refPriority.findUnique({ where: { code } }) },
    { field: 'preferredContactMethodCode', code: refs.preferredContactMethodCode, find: (code: string) => db.refContactMethod.findUnique({ where: { code } }) } // prettier-ignore
  ]

  for (const check of checks) {
    if (check.code && !(await check.find(check.code))) return { field: check.field, message: 'Not found, pick another one' }
  }

  return null
}

export async function getLeadByCode(dbCode: string | null, code?: number | null) {
  if (!dbCode || !code) return null

  try {
    //* another company's lead reads as missing
    return await db.lead.findFirst({ where: { code, dbCode, deletedAt: null }, include: COMMON_LEAD_INCLUDE })
  } catch (err: any) {
    logger.error(err, '[GET_LEAD_BY_CODE_ERROR]:')
    return null
  }
}

//* the table and the board filter the same way
function buildLeadsWhere(dbCode: string, params: KanbanBoardParams, baseWhere: Prisma.LeadWhereInput = {}) {
  const { globalFilter, columnFilters = [], isShowDeleted } = params

  const modelName: keyof PModels = 'Lead'

  //* initialize where input
  const where: Prisma.LeadWhereInput = { ...baseWhere, dbCode, ...(isShowDeleted ? {} : { deletedAt: null }) }

  //* global filter
  if (globalFilter) {
    const filter = buildGlobalFilterWhere<typeof modelName>(globalFilter, {
      stringFields: ['name', 'contactName', 'email', 'mobilePhone', 'cardCode', 'salesPersonName'],
      numericFields: ['code'],
      relationFields: [
        { relation: 'stage', fields: ['name'] },
        { relation: 'source', fields: ['name'], relationNullable: true },
        { relation: 'priority', fields: ['name'], relationNullable: true },
        { relation: 'industry', fields: ['name'], relationNullable: true },
        { relation: 'handledBy', fields: ['name'], relationNullable: true }
      ]
    })

    Object.assign(where, filter)
  }

  //* column filters
  if (columnFilters.length > 0) {
    const currentFilters = where.AND as Prisma.LeadWhereInput[]
    const { otherFilters, sapStatusWhere } = splitSapStatusFilter(columnFilters)

    const filters = buildColumnFiltersWhere<typeof modelName>(otherFilters, {
      dateFields: [{ field: 'createdAt' }, { field: 'updatedAt' }],
      relationFields: [
        { id: 'stageName', relation: 'stage', field: 'name' },
        { id: 'sourceName', relation: 'source', field: 'name', relationNullable: true },
        { id: 'priorityName', relation: 'priority', field: 'name', relationNullable: true },
        { id: 'industryName', relation: 'industry', field: 'name', relationNullable: true }
      ]
    })

    //! in AND, the global search sets its own OR
    where.AND = [...(currentFilters ?? []), ...filters, ...(sapStatusWhere ? [sapStatusWhere] : [])]
  }

  return where
}

export async function getDataTableLeadsSvr(dbCode: string, params: DataTableParams, baseWhere: Prisma.LeadWhereInput = {}) {
  const { perPage, offset, globalFilter, sorting, columnFilters, isExport, isShowDeleted } = getDataTableParams(params)

  const modelName: keyof PModels = 'Lead'

  const where = buildLeadsWhere(dbCode, { globalFilter, columnFilters, isShowDeleted }, baseWhere)

  //* initialize order input
  const orderBy: Prisma.LeadOrderByWithRelationInput[] = buildOrderBy<typeof modelName>(sorting, {
    relationFields: [
      { id: 'stageName', relation: 'stage', field: 'name' },
      { id: 'sourceName', relation: 'source', field: 'name' },
      { id: 'priorityName', relation: 'priority', field: 'name' },
      { id: 'industryName', relation: 'industry', field: 'name' },
      { id: 'handledByName', relation: 'handledBy', field: 'name' }
    ]
  })

  try {
    const [data, rowCount] = await db.$transaction([
      db.lead.findMany({ where, ...(isExport ? {} : { skip: offset, take: perPage }), orderBy, include: COMMON_LEAD_INCLUDE }),
      db.lead.count({ where })
    ])

    return { data, rowCount }
  } catch (err: any) {
    logger.error(err, '[GET_DATA_TABLE_LEADS_ERROR]:')
    return { data: [], rowCount: 0 }
  }
}

export const getDataTableLeadsSvrClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(dataTableParamsSchema)
  .action(async ({ ctx, parsedInput }) =>
    getDataTableLeadsSvr(ctx.dbCode, withShowDeletedAllowed(ctx.ability, PERMISSIONS_CODES.LEADS, parsedInput))
  )

//* live leads that are not customers yet, for pickers
export const getDataTableLeadPickerSvrClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(dataTableParamsSchema)
  .action(async ({ ctx, parsedInput }) =>
    getDataTableLeadsSvr(ctx.dbCode, { ...parsedInput, isShowDeleted: false }, { convertedAt: null })
  )

//* every stage column with its first page and its total
export async function getKanbanLeadsSvr(dbCode: string, params: KanbanBoardParams): Promise<KanbanColumn<LeadWithInclude>[]> {
  const where = buildLeadsWhere(dbCode, params)

  try {
    const groups = await db.lead.groupBy({ by: ['stageCode'], where, _count: { _all: true } })
    const totals = new Map(groups.map((group) => [group.stageCode, group._count._all]))

    const stageRows = await db.refLeadStage.findMany({
      where: { OR: [{ deletedAt: null, isActive: true }, { code: { in: [...totals.keys()] } }] },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }]
    })

    const stages = toKanbanStages(stageRows, totals, params)

    const pages = await db.$transaction(
      stages.map((stage) =>
        db.lead.findMany({
          where: { AND: [where, { stageCode: stage.code }] },
          orderBy: KANBAN_ORDER_BY,
          take: KANBAN_TAKE,
          include: COMMON_LEAD_INCLUDE
        })
      )
    )

    return stages.map((stage, index) => ({ stage, total: totals.get(stage.code) ?? 0, ...toKanbanPage(pages[index]) }))
  } catch (err: any) {
    logger.error(err, '[GET_KANBAN_LEADS_ERROR]:')
    return []
  }
}

//* the next page of one stage column
export async function getKanbanLeadColumnSvr(dbCode: string, params: KanbanColumnParams): Promise<KanbanPage<LeadWithInclude>> {
  const where = buildLeadsWhere(dbCode, params)

  try {
    const rows = await db.lead.findMany({
      where: { AND: [where, { stageCode: params.stageCode }, getKanbanCursorWhere(params.cursor)] },
      orderBy: KANBAN_ORDER_BY,
      take: KANBAN_TAKE,
      include: COMMON_LEAD_INCLUDE
    })

    return toKanbanPage(rows)
  } catch (err: any) {
    logger.error(err, '[GET_KANBAN_LEAD_COLUMN_ERROR]:')
    return { items: [], nextCursor: null }
  }
}

export const getKanbanLeadsSvrClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(kanbanBoardParamsSchema)
  .action(async ({ ctx, parsedInput }) => {
    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.LEADS)) return []
    return getKanbanLeadsSvr(ctx.dbCode, withShowDeletedAllowed(ctx.ability, PERMISSIONS_CODES.LEADS, parsedInput))
  })

export const getKanbanLeadColumnSvrClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(kanbanColumnParamsSchema)
  .action(async ({ ctx, parsedInput }) => {
    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.LEADS)) return { items: [], nextCursor: null }
    return getKanbanLeadColumnSvr(ctx.dbCode, withShowDeletedAllowed(ctx.ability, PERMISSIONS_CODES.LEADS, parsedInput))
  })

export const upsertLead = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(leadFormSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { code, ...form } = parsedInput
    const { dbCode, userCode, ability } = ctx
    const actionTag = 'UPSERT_LEAD'
    const isCreate = code === -1

    const requiredAction = isCreate ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT

    if (!ability?.can(requiredAction, PERMISSIONS_CODES.LEADS)) {
      return { status: 403, error: true, message: 'You are not allowed to do this!', action: actionTag }
    }

    //* only convert to customer sets this stage
    if (isCreate && form.stageCode === LEAD_STAGE_CODES.CONVERTED) {
      const message = 'Use Convert to Customer instead'
      return { status: 400, error: true, message, action: actionTag, paths: [{ field: 'stageCode', message }] }
    }

    //* blank text is stored as null
    const data = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value === '' ? null : value])) as typeof form

    //* set once sap took the rename, so a failed commit can put the old name back
    let renamed: { cardCode: string; previousName: string } | null = null

    try {
      //* an edit keeps the stored stage, so only a new lead's stage is checked
      const missingReference = await findMissingLeadReference({ ...data, stageCode: isCreate ? data.stageCode : '' })

      if (missingReference) {
        return { status: 400, error: true, message: 'Some picked options no longer exist!', action: actionTag, paths: [missingReference] }
      }

      //* update lead
      if (!isCreate) {
        const lead = await db.lead.findFirst({ where: { code, dbCode, deletedAt: null } })

        if (!lead) return { status: 404, error: true, message: 'Lead not found!', action: actionTag }
        if (lead.convertedAt) return { status: 400, error: true, message: 'Converted leads cannot be edited!', action: actionTag }

        const isRenamed = !!lead.cardCode && lead.name !== data.name

        //* the sap rename runs last, so its failure rolls back the row
        await db.$transaction(
          async (tx) => {
            //* guarded on the sap code too, a stage update may have created the sap lead under the old name
            //* the stage only moves through a stage update, so its value is left out
            const { stageCode: _stageCode, ...editable } = data
            const result = await tx.lead.updateMany({
              where: { code, convertedAt: null, cardCode: lead.cardCode },
              data: { ...editable, updatedBy: userCode }
            })
            if (result.count === 0) throw new LeadChangedError()

            if (isRenamed) {
              const sapResult = await sapFetch(dbCode, 'bp.update', { params: { cardCode: lead.cardCode! }, body: { CardName: data.name } })
              if (!sapResult.ok) throw new SapCallError(sapResult.message)

              renamed = { cardCode: lead.cardCode!, previousName: lead.name }
            }
          },
          { timeout: LEAD_SAP_TRANSACTION_TIMEOUT }
        )

        return { status: 200, error: false, message: 'Lead updated successfully!', data: { lead: { code } }, action: actionTag } // prettier-ignore
      }

      const stage = await db.refLeadStage.findUnique({ where: { code: data.stageCode } })

      //* portal only until it enters a stage that creates the sap lead
      if (!stage?.shouldCreateSapLead) {
        const newLead = await db.lead.create({ data: { ...data, dbCode, createdBy: userCode, updatedBy: userCode } })

        return { status: 200, error: false, message: 'Lead created successfully!', data: { lead: { code: newLead.code } }, action: actionTag } // prettier-ignore
      }

      const sapLead = await createSapLead(dbCode, data.name)

      if (!sapLead.ok) return toSapFailure(sapLead, actionTag)

      try {
        const newLead = await db.lead.create({
          data: { ...data, dbCode, cardCode: sapLead.cardCode, createdBy: userCode, updatedBy: userCode }
        })

        return { status: 200, error: false, message: 'Lead created successfully!', data: { lead: { code: newLead.code } }, action: actionTag } // prettier-ignore
      } catch (err: any) {
        logger.error(err, `[${actionTag}_ERROR]:`)

        //* undo the sap lead so a retry does not make a duplicate
        const isUndone = await undoSapLead(dbCode, sapLead.cardCode, actionTag)

        if (!isUndone) {
          return { status: 500, error: true, message: `Could not save the lead, and SAP lead ${sapLead.cardCode} could not be removed. Delete it in SAP before trying again.`, action: actionTag } // prettier-ignore
        }

        return {
          status: 500,
          error: true,
          message: 'Could not save the lead, the SAP lead was removed. Please try again.',
          action: actionTag
        }
      }
    } catch (err: any) {
      if (err instanceof SapCallError) return { status: 502, error: true, message: err.message, action: actionTag }
      if (err instanceof LeadChangedError) return { status: 409, error: true, message: 'This lead changed meanwhile, refresh and try again!', action: actionTag } // prettier-ignore

      //* sap took the new name but postgres did not commit, so put the old name back
      const sapRename = renamed as { cardCode: string; previousName: string } | null

      if (sapRename) {
        const undo = await sapFetch(dbCode, 'bp.update', {
          params: { cardCode: sapRename.cardCode },
          body: { CardName: sapRename.previousName }
        })
        if (!undo.ok) logger.error({ cardCode: sapRename.cardCode, message: undo.message }, `[${actionTag}_SAP_UNDO_ERROR]:`)
      }

      logger.error(err, `[${actionTag}_ERROR]:`)

      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })

export const deleteLead = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(leadCodeSchema)
  .action(async ({ ctx, parsedInput }) => {
    const actionTag = 'DELETE_LEAD'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.DELETE, PERMISSIONS_CODES.LEADS)) {
      return { status: 403, error: true, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const lead = await db.lead.findFirst({ where: { code: parsedInput.code, dbCode: ctx.dbCode } })

      if (!lead) return { status: 404, error: true, message: 'Lead not found!', action: actionTag }
      if (lead.convertedAt) return { status: 400, error: true, message: 'Converted leads cannot be deleted!', action: actionTag }

      //* portal only, the sap lead stays so restore needs nothing from sap
      await db.lead.update({ where: { code: lead.code }, data: { deletedAt: new Date(), deletedBy: ctx.userCode } })

      return { status: 200, error: false, message: 'Lead deleted successfully!', action: actionTag }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)

      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })

export const restoreLead = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(leadCodeSchema)
  .action(async ({ ctx, parsedInput }) => {
    const actionTag = 'RESTORE_LEAD'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.RESTORE, PERMISSIONS_CODES.LEADS)) {
      return { status: 403, error: true, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const lead = await db.lead.findFirst({ where: { code: parsedInput.code, dbCode: ctx.dbCode } })

      if (!lead) return { status: 404, error: true, message: 'Lead not found!', action: actionTag }

      await db.lead.update({ where: { code: lead.code }, data: { deletedAt: null, deletedBy: null, updatedBy: ctx.userCode } })

      return { status: 200, error: false, message: 'Lead restored successfully!', action: actionTag }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)

      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })

export const convertLead = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(convertLeadFormSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { dbCode, userCode, ability } = ctx
    const actionTag = 'CONVERT_LEAD'

    const isAllowed =
      ability?.can(PERMISSIONS_ALLOWED_ACTIONS.EDIT, PERMISSIONS_CODES.LEADS) &&
      ability?.can(PERMISSIONS_ALLOWED_ACTIONS.CREATE, PERMISSIONS_CODES.BUSINESS_PARTNERS)

    if (!isAllowed) return { status: 403, error: true, message: 'You are not allowed to do this!', action: actionTag }

    let isSapUpdated = false
    let cardCode: string | null = null
    let previousName = ''

    try {
      const lead = await db.lead.findFirst({ where: { code: parsedInput.leadCode, dbCode, deletedAt: null } })

      if (!lead) return { status: 404, error: true, message: 'Lead not found!', action: actionTag }
      if (lead.convertedAt) return { status: 400, error: true, message: 'This lead is already a customer!', action: actionTag }

      if (!lead.cardCode) {
        const message = 'This lead is only in the portal. Move it to a stage that creates it in SAP first.'
        return { status: 400, error: true, message, action: actionTag }
      }

      cardCode = lead.cardCode
      previousName = lead.name
      const body = toConvertLeadBody(parsedInput)

      //* the sap patch runs last, so its failure leaves postgres untouched
      await db.$transaction(
        async (tx) => {
          //* guarded on convertedAt, so a second click can't convert twice
          const converted = await tx.lead.updateMany({
            where: { code: lead.code, convertedAt: null },
            //* the dialog can rename the bp, so the lead follows it
            data: {
              name: parsedInput.CardName,
              convertedAt: new Date(),
              convertedBy: userCode,
              stageCode: LEAD_STAGE_CODES.CONVERTED,
              stageChangedAt: new Date(),
              updatedBy: userCode
            }
          })

          if (converted.count === 0) throw new LeadConvertedError()

          await tx.leadStageUpdate.create({
            data: {
              leadCode: lead.code,
              prevStageCode: lead.stageCode,
              newStageCode: LEAD_STAGE_CODES.CONVERTED,
              remarks: `Converted to customer ${lead.cardCode}`,
              createdBy: userCode,
              updatedBy: userCode
            }
          })

          await tx.opportunity.updateMany({
            where: { leadCode: lead.code, deletedAt: null },
            data: { cardCode: lead.cardCode, cardName: parsedInput.CardName, updatedBy: userCode }
          })

          const sapResult = await sapFetch(dbCode, 'bp.update', { params: { cardCode: lead.cardCode! }, body })
          if (!sapResult.ok) throw new SapCallError(sapResult.message)

          isSapUpdated = true
        },
        { timeout: LEAD_SAP_TRANSACTION_TIMEOUT }
      )

      return { status: 200, error: false, message: 'Lead converted to customer successfully!', data: { cardCode }, action: actionTag }
    } catch (err: any) {
      if (err instanceof SapCallError) return { status: 502, error: true, message: err.message, action: actionTag }
      if (err instanceof LeadConvertedError) return { status: 400, error: true, message: 'This lead is already a customer!', action: actionTag } // prettier-ignore

      //* sap took the patch but postgres did not commit, so put the sap lead back
      if (isSapUpdated && cardCode) {
        logger.error(err, `[${actionTag}_ERROR]:`)

        //* the old name goes back too, postgres rolled the rename back
        const undo = await sapFetch(dbCode, 'bp.update', { params: { cardCode }, body: { CardType: 'cLid', CardName: previousName } })

        if (!undo.ok) {
          logger.error({ cardCode, leadCode: parsedInput.leadCode, message: undo.message }, `[${actionTag}_SAP_UNDO_ERROR]:`)
          return { status: 500, error: true, message: `Could not save the lead, and SAP ${cardCode} could not be set back to a lead. Fix it in SAP before trying again.`, action: actionTag } // prettier-ignore
        }

        return {
          status: 500,
          error: true,
          message: 'Could not save the lead, SAP was set back to a lead. Please try again.',
          action: actionTag
        }
      }

      logger.error(err, `[${actionTag}_ERROR]:`)

      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })
