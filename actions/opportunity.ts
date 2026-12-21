'use server'

import { action, authenticationMiddleware, tenantMiddleware } from '@/lib/safe-action'
import db from '@/lib/db'
import { logger } from '@/lib/logger'
import { Prisma } from '@/prisma/generated/client'
import { PModels } from '@/types/prisma'
import { DataTableParams, dataTableParamsSchema } from '@/schema/data-table'
import { buildColumnFiltersWhere, buildGlobalFilterWhere, buildOrderBy, getDataTableParams } from '@/lib/data-table'
import { opportunityCodeSchema, opportunityFormSchema } from '@/schema/opportunity'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { toOpportunityRow } from '@/lib/opportunity'
import { sapFetch } from '@/lib/sap/service-layer'
import { buildSapTableQuery, SapTableConfig } from '@/lib/sap/odata'
import { SapBusinessPartner } from '@/types/sap'
import { KanbanBoardParams, kanbanBoardParamsSchema, KanbanColumnParams, kanbanColumnParamsSchema } from '@/schema/kanban'
import { getKanbanCursorWhere, KANBAN_ORDER_BY, KANBAN_TAKE, toKanbanPage, toKanbanStages } from '@/lib/kanban-server'
import { KanbanColumn, KanbanPage } from '@/types/kanban'
import { withShowDeletedAllowed } from '@/lib/authorization'

const USER_SUMMARY_SELECT = { code: true, name: true, isActive: true, deletedAt: true } satisfies Prisma.UserSelect

const OPPORTUNITY_INCLUDE = {
  stage: true,
  priority: true,
  source: true,
  owner: { select: USER_SUMMARY_SELECT },
  lead: { select: { code: true, name: true, cardCode: true, convertedAt: true, deletedAt: true } },
  products: { include: { product: true } }
} satisfies Prisma.OpportunityInclude

type OpportunityWithInclude = Prisma.OpportunityGetPayload<{ include: typeof OPPORTUNITY_INCLUDE }>

export type OpportunityRow = ReturnType<typeof toOpportunityRow<OpportunityWithInclude>>

//* customers and suppliers, leads are picked from the portal
const BP_PICKER_BASE_FILTER = "CardType ne 'cLid' and Valid eq 'tYES' and Frozen eq 'tNO'"

export type BusinessPartnerPickerRow = Pick<SapBusinessPartner, 'CardCode' | 'CardName' | 'CardType' | 'Currency'>

export async function getOpportunityByCode(dbCode: string | null, code?: number | null) {
  if (!dbCode || !code) return null

  try {
    //* another company's opportunity reads as missing
    const opportunity = await db.opportunity.findFirst({ where: { code, dbCode, deletedAt: null }, include: OPPORTUNITY_INCLUDE })

    return opportunity ? toOpportunityRow(opportunity) : null
  } catch (err: any) {
    logger.error(err, '[GET_OPPORTUNITY_BY_CODE_ERROR]:')
    return null
  }
}

export async function getOpportunitiesByLeadCode(dbCode: string | null, leadCode?: number | null): Promise<OpportunityRow[]> {
  if (!dbCode || !leadCode) return []

  try {
    const opportunities = await db.opportunity.findMany({
      where: { dbCode, leadCode, deletedAt: null },
      include: OPPORTUNITY_INCLUDE,
      orderBy: { createdAt: 'desc' }
    })

    return opportunities.map(toOpportunityRow)
  } catch (err: any) {
    logger.error(err, '[GET_OPPORTUNITIES_BY_LEAD_CODE_ERROR]:')
    return []
  }
}

//* the table and the board filter the same way
function buildOpportunitiesWhere(dbCode: string, params: KanbanBoardParams) {
  const { globalFilter, columnFilters = [], isShowDeleted } = params

  const modelName: keyof PModels = 'Opportunity'

  //* initialize where input
  const where: Prisma.OpportunityWhereInput = { dbCode, ...(isShowDeleted ? {} : { deletedAt: null }) }

  //* global filter
  if (globalFilter) {
    const filter = buildGlobalFilterWhere<typeof modelName>(globalFilter, {
      stringFields: ['title', 'cardName', 'cardCode', 'contactName'],
      numericFields: ['code'],
      relationFields: [
        { relation: 'lead', fields: ['name'], relationNullable: true },
        { relation: 'stage', fields: ['name'] },
        { relation: 'owner', fields: ['name'] }
      ]
    })

    Object.assign(where, filter)
  }

  //* column filters
  if (columnFilters.length > 0) {
    const currentFilters = where.AND as Prisma.OpportunityWhereInput[]

    const filters = buildColumnFiltersWhere<typeof modelName>(columnFilters, {
      dateFields: [{ field: 'expectedCloseDate', nullable: true }, { field: 'createdAt' }, { field: 'updatedAt' }],
      relationFields: [
        { id: 'stageName', relation: 'stage', field: 'name' },
        { id: 'status', relation: 'stage', field: 'status' },
        { id: 'ownerName', relation: 'owner', field: 'name' }
      ]
    })

    where.AND = [...(currentFilters ?? []), ...filters]
  }

  return where
}

export async function getDataTableOpportunitiesSvr(dbCode: string, params: DataTableParams) {
  const { perPage, offset, globalFilter, sorting, columnFilters, isExport, isShowDeleted } = getDataTableParams(params)

  const modelName: keyof PModels = 'Opportunity'

  const where = buildOpportunitiesWhere(dbCode, { globalFilter, columnFilters, isShowDeleted })

  //* initialize order input
  const orderBy: Prisma.OpportunityOrderByWithRelationInput[] = buildOrderBy<typeof modelName>(sorting, {
    relationFields: [
      { id: 'stageName', relation: 'stage', field: 'name' },
      { id: 'status', relation: 'stage', field: 'status' },
      { id: 'probability', relation: 'stage', field: 'probability' },
      { id: 'ownerName', relation: 'owner', field: 'name' }
    ]
  })

  try {
    const [data, rowCount] = await db.$transaction([
      db.opportunity.findMany({ where, ...(isExport ? {} : { skip: offset, take: perPage }), orderBy, include: OPPORTUNITY_INCLUDE }),
      db.opportunity.count({ where })
    ])

    return { data: data.map(toOpportunityRow), rowCount }
  } catch (err: any) {
    logger.error(err, '[GET_DATA_TABLE_OPPORTUNITIES_ERROR]:')
    return { data: [] as OpportunityRow[], rowCount: 0 }
  }
}

export const getDataTableOpportunitiesSvrClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(dataTableParamsSchema)
  .action(async ({ ctx, parsedInput }) =>
    getDataTableOpportunitiesSvr(ctx.dbCode, withShowDeletedAllowed(ctx.ability, PERMISSIONS_CODES.OPPORTUNITIES, parsedInput))
  )

//* every stage column with its first page and its total
export async function getKanbanOpportunitiesSvr(dbCode: string, params: KanbanBoardParams): Promise<KanbanColumn<OpportunityRow>[]> {
  const where = buildOpportunitiesWhere(dbCode, params)

  try {
    const groups = await db.opportunity.groupBy({ by: ['stageCode'], where, _count: { _all: true } })
    const totals = new Map(groups.map((group) => [group.stageCode, group._count._all]))

    const stageRows = await db.refOpportunityStage.findMany({
      where: { OR: [{ deletedAt: null, isActive: true }, { code: { in: [...totals.keys()] } }] },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }]
    })

    const stages = toKanbanStages(stageRows, totals, params)

    const pages = await db.$transaction(
      stages.map((stage) =>
        db.opportunity.findMany({
          where: { AND: [where, { stageCode: stage.code }] },
          orderBy: KANBAN_ORDER_BY,
          take: KANBAN_TAKE,
          include: OPPORTUNITY_INCLUDE
        })
      )
    )

    return stages.map((stage, index) => {
      const { items, nextCursor } = toKanbanPage(pages[index])
      return { stage, total: totals.get(stage.code) ?? 0, items: items.map(toOpportunityRow), nextCursor }
    })
  } catch (err: any) {
    logger.error(err, '[GET_KANBAN_OPPORTUNITIES_ERROR]:')
    return []
  }
}

//* the next page of one stage column
export async function getKanbanOpportunityColumnSvr(dbCode: string, params: KanbanColumnParams): Promise<KanbanPage<OpportunityRow>> {
  const where = buildOpportunitiesWhere(dbCode, params)

  try {
    const rows = await db.opportunity.findMany({
      where: { AND: [where, { stageCode: params.stageCode }, getKanbanCursorWhere(params.cursor)] },
      orderBy: KANBAN_ORDER_BY,
      take: KANBAN_TAKE,
      include: OPPORTUNITY_INCLUDE
    })

    const { items, nextCursor } = toKanbanPage(rows)
    return { items: items.map(toOpportunityRow), nextCursor }
  } catch (err: any) {
    logger.error(err, '[GET_KANBAN_OPPORTUNITY_COLUMN_ERROR]:')
    return { items: [], nextCursor: null }
  }
}

export const getKanbanOpportunitiesSvrClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(kanbanBoardParamsSchema)
  .action(async ({ ctx, parsedInput }) => {
    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.OPPORTUNITIES)) return []
    return getKanbanOpportunitiesSvr(ctx.dbCode, withShowDeletedAllowed(ctx.ability, PERMISSIONS_CODES.OPPORTUNITIES, parsedInput))
  })

export const getKanbanOpportunityColumnSvrClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(kanbanColumnParamsSchema)
  .action(async ({ ctx, parsedInput }) => {
    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.OPPORTUNITIES)) return { items: [], nextCursor: null }
    return getKanbanOpportunityColumnSvr(ctx.dbCode, withShowDeletedAllowed(ctx.ability, PERMISSIONS_CODES.OPPORTUNITIES, parsedInput))
  })

export async function getDataTableBusinessPartnerPickerSvr(dbCode: string, params: DataTableParams) {
  try {
    const config: SapTableConfig = {
      globalColumns: ['CardCode', 'CardName'],
      matchNothing: "CardCode eq ''",
      columns: { CardCode: { field: 'CardCode', type: 'text' }, CardName: { field: 'CardName', type: 'text' } },
      sortFields: { CardCode: 'CardCode', CardName: 'CardName' }
    }

    const { $top, $skip, ...query } = buildSapTableQuery({ ...params, isExport: false }, config)
    const $filter = query.$filter ? `${BP_PICKER_BASE_FILTER} and (${query.$filter})` : BP_PICKER_BASE_FILTER

    const [list, count] = await Promise.all([
      sapFetch(dbCode, 'bp.list', { query: { ...query, $filter, $select: 'CardCode,CardName,CardType,Currency', $orderby: query.$orderby ?? 'CardCode', $top, $skip } }), // prettier-ignore
      sapFetch(dbCode, 'bp.count', { query: { $filter } })
    ])

    if (!list.ok) throw new Error(list.message)

    const data: BusinessPartnerPickerRow[] = list.data.value
    return { data, rowCount: count.ok ? Number(count.data) : data.length, error: null as string | null }
  } catch (err: any) {
    logger.error(err, '[GET_DATA_TABLE_BUSINESS_PARTNER_PICKER_ERROR]:')
    return {
      data: [] as BusinessPartnerPickerRow[],
      rowCount: 0,
      error: err instanceof Error ? err.message : 'Could not load business partners from SAP.'
    }
  }
}

export const getDataTableBusinessPartnerPickerSvrClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(dataTableParamsSchema)
  .action(async ({ ctx, parsedInput }) => {
    const canWrite =
      ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.CREATE, PERMISSIONS_CODES.OPPORTUNITIES) ||
      ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.EDIT, PERMISSIONS_CODES.OPPORTUNITIES)

    if (!canWrite) return { data: [] as BusinessPartnerPickerRow[], rowCount: 0, error: 'You are not allowed to do this!' }

    return getDataTableBusinessPartnerPickerSvr(ctx.dbCode, parsedInput)
  })

export const upsertOpportunity = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(opportunityFormSchema)
  .action(async ({ ctx, parsedInput }) => {
    //* leadName is display only, so it stays out of the prisma data
    const { code, linkType, productCodes, leadCode: formLeadCode, cardCode: formCardCode, cardName: formCardName, leadName, ...form } = parsedInput
    const { dbCode, userCode, ability } = ctx
    const actionTag = 'UPSERT_OPPORTUNITY'
    const isCreate = code === -1

    const requiredAction = isCreate ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT

    if (!ability?.can(requiredAction, PERMISSIONS_CODES.OPPORTUNITIES)) {
      return { status: 403, error: true, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const existing = isCreate ? null : await db.opportunity.findFirst({ where: { code, dbCode, deletedAt: null } })

      if (!isCreate && !existing) return { status: 404, error: true, message: 'Opportunity not found!', action: actionTag }

      //* only the side the radio picked is kept
      let link: { leadCode: number | null; cardCode: string | null; cardName: string | null }

      if (linkType === 'LEAD') {
        //* the record's own lead stays valid even after it was deleted
        const isStoredLead = !!existing && existing.leadCode === formLeadCode
        const lead = await db.lead.findFirst({ where: { code: formLeadCode!, dbCode, ...(!isStoredLead && { deletedAt: null }) } })

        if (!lead) {
          return {
            status: 400,
            error: true,
            message: 'Lead not found',
            action: actionTag,
            paths: [{ field: 'leadCode', message: 'Lead not found' }]
          }
        }

        if (lead.convertedAt) {
          const message = 'This lead is already a customer, pick the customer instead'
          return { status: 400, error: true, message, action: actionTag, paths: [{ field: 'leadCode', message }] }
        }

        link = { leadCode: lead.code, cardCode: null, cardName: null }
      } else {
        const isStoredCard = !!existing?.cardCode && existing.cardCode === formCardCode
        let cardName = existing?.cardName ?? null

        //* a new pick is checked in sap, the name comes from sap, not the client
        if (!isStoredCard) {
          const bp = await sapFetch(dbCode, 'bp.get', {
            params: { cardCode: formCardCode! },
            query: { $select: 'CardCode,CardName,CardType,Valid,Frozen' }
          })

          const isPickable = bp.ok && bp.data.CardType !== 'cLid' && bp.data.Valid !== 'tNO' && bp.data.Frozen !== 'tYES'

          if (!bp.ok || !isPickable) {
            const message = 'Pick an active customer or supplier'
            return { status: 400, error: true, message, action: actionTag, paths: [{ field: 'cardCode', message }] }
          }

          cardName = bp.data.CardName
        }

        //* a converted lead's opportunity keeps its lead for history
        const previousLead = existing?.leadCode ? await db.lead.findUnique({ where: { code: existing.leadCode } }) : null
        const isSameCustomer = !!previousLead?.cardCode && previousLead.cardCode === formCardCode

        link = {
          leadCode: isSameCustomer ? previousLead!.code : null,
          cardCode: formCardCode ?? null,
          cardName: cardName ?? formCardName ?? null
        }
      }

      //* the record's own stage stays valid even after it was deleted
      //* the stage only moves through a stage update, an edit keeps the stored one
      const stageCode = existing ? existing.stageCode : form.stageCode
      const stage = await db.refOpportunityStage.findFirst({ where: { code: stageCode, ...(!existing && { deletedAt: null }) } })

      if (!stage) {
        return {
          status: 400,
          error: true,
          message: 'Stage not found',
          action: actionTag,
          paths: [{ field: 'stageCode', message: 'Stage not found' }]
        }
      }

      //* a new record on a closing stage fills a blank close date, later moves are the stage update's job
      const isClosing = stage.status === 'WON' || stage.status === 'LOST'
      const actualCloseDate = form.actualCloseDate ?? (!existing && isClosing ? new Date() : null)

      const data = {
        ...form,
        stageCode,
        ...link,
        actualCloseDate,
        description: form.description || null,
        currency: form.currency || null,
        contactName: form.contactName || null,
        priorityCode: form.priorityCode || null,
        sourceCode: form.sourceCode || null
      }

      const saved = await db.$transaction(async (tx) => {
        const opportunity = existing
          ? await tx.opportunity.update({ where: { code: existing.code }, data: { ...data, updatedBy: userCode } })
          : await tx.opportunity.create({ data: { ...data, dbCode, createdBy: userCode, updatedBy: userCode } })

        //* replace the product set
        await tx.opportunityProduct.deleteMany({ where: { opportunityCode: opportunity.code } })

        if (productCodes.length > 0) {
          await tx.opportunityProduct.createMany({
            data: [...new Set(productCodes)].map((productCode) => ({ opportunityCode: opportunity.code, productCode }))
          })
        }

        return opportunity
      })

      return {
        status: 200,
        error: false,
        message: isCreate ? 'Opportunity created successfully!' : 'Opportunity updated successfully!',
        data: { opportunity: { code: saved.code } },
        action: actionTag
      }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)

      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })

export const deleteOpportunity = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(opportunityCodeSchema)
  .action(async ({ ctx, parsedInput }) => {
    const actionTag = 'DELETE_OPPORTUNITY'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.DELETE, PERMISSIONS_CODES.OPPORTUNITIES)) {
      return { status: 403, error: true, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const opportunity = await db.opportunity.findFirst({ where: { code: parsedInput.code, dbCode: ctx.dbCode } })

      if (!opportunity) return { status: 404, error: true, message: 'Opportunity not found!', action: actionTag }

      await db.opportunity.update({ where: { code: opportunity.code }, data: { deletedAt: new Date(), deletedBy: ctx.userCode } })

      return { status: 200, error: false, message: 'Opportunity deleted successfully!', action: actionTag }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)

      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })

export const restoreOpportunity = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(opportunityCodeSchema)
  .action(async ({ ctx, parsedInput }) => {
    const actionTag = 'RESTORE_OPPORTUNITY'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.RESTORE, PERMISSIONS_CODES.OPPORTUNITIES)) {
      return { status: 403, error: true, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const opportunity = await db.opportunity.findFirst({ where: { code: parsedInput.code, dbCode: ctx.dbCode } })

      if (!opportunity) return { status: 404, error: true, message: 'Opportunity not found!', action: actionTag }

      await db.opportunity.update({
        where: { code: opportunity.code },
        data: { deletedAt: null, deletedBy: null, updatedBy: ctx.userCode }
      })

      return { status: 200, error: false, message: 'Opportunity restored successfully!', action: actionTag }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)

      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })
