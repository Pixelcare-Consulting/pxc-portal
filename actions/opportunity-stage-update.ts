'use server'

import z from 'zod'

import { logger } from '@/lib/logger'
import { DataTableParams, dataTableParamsSchema } from '@/schema/data-table'
import { buildColumnFiltersWhere, buildGlobalFilterWhere, buildOrderBy, getDataTableParams } from '@/lib/data-table'
import { PModels } from '@/types/prisma'
import db from '@/lib/db'
import { action, authenticationMiddleware, tenantMiddleware } from '@/lib/safe-action'
import { Prisma } from '@/prisma/generated/client'
import { opportunityStageUpdateFormSchema } from '@/schema/stage-update'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'

const COMMON_OPPORTUNITY_STAGE_UPDATE_INCLUDE = {
  prevStage: true,
  newStage: true,
  createdByUser: { select: { code: true, name: true } },
  updatedByUser: { select: { code: true, name: true } }
} satisfies Prisma.OpportunityStageUpdateInclude

export type OpportunityStageUpdateWithInclude = Prisma.OpportunityStageUpdateGetPayload<{
  include: typeof COMMON_OPPORTUNITY_STAGE_UPDATE_INCLUDE
}>

//* the opportunity moved between the read and the write
class StageChangedError extends Error {}

export async function getOpportunityStageUpdateById(dbCode: string, id?: string | null) {
  if (!id) return null

  try {
    //* another company's entry reads as missing
    return await db.opportunityStageUpdate.findFirst({
      where: { id, opportunity: { dbCode } },
      include: COMMON_OPPORTUNITY_STAGE_UPDATE_INCLUDE
    })
  } catch (err: any) {
    logger.error(err, '[GET_OPPORTUNITY_STAGE_UPDATE_BY_ID_ERROR]:')
    return null
  }
}

export const getOpportunityStageUpdateByIdClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(z.object({ id: z.string().nullish() }))
  .action(async ({ ctx, parsedInput }) => getOpportunityStageUpdateById(ctx.dbCode, parsedInput.id))

export async function getDataTableOpportunityStageUpdatesSvr(dbCode: string, opportunityCode: number, params: DataTableParams) {
  const { perPage, offset, globalFilter, sorting, columnFilters, isExport, isShowDeleted } = getDataTableParams(params)

  const modelName: keyof PModels = 'OpportunityStageUpdate'

  //* initialize where input
  //* scoped to one opportunity of the session's company
  const where: Prisma.OpportunityStageUpdateWhereInput = {
    opportunityCode,
    opportunity: { dbCode },
    ...(isShowDeleted ? {} : { deletedAt: null })
  }

  //* global filter
  if (globalFilter) {
    const filter = buildGlobalFilterWhere<typeof modelName>(globalFilter, {
      stringFields: ['remarks'],
      relationFields: [
        { relation: 'prevStage', fields: ['name'], relationNullable: true },
        { relation: 'newStage', fields: ['name'] },
        { relation: 'createdByUser', fields: ['name'], relationNullable: true },
        { relation: 'updatedByUser', fields: ['name'], relationNullable: true }
      ]
    })

    Object.assign(where, filter)
  }

  //* column filters
  if (columnFilters.length > 0) {
    const currentFilters = where.AND as Prisma.OpportunityStageUpdateWhereInput[]

    const filters = buildColumnFiltersWhere<typeof modelName>(columnFilters, {
      dateFields: [{ field: 'createdAt' }, { field: 'updatedAt' }],
      relationFields: [
        { id: 'prevStageName', relation: 'prevStage', field: 'name', relationNullable: true },
        { id: 'newStageName', relation: 'newStage', field: 'name' }
      ]
    })

    where.AND = [...(currentFilters ?? []), ...filters]
  }

  //* initialize order input
  //* the cards have no sort ui, newest first unless a sort arrives
  const sorted = buildOrderBy<typeof modelName>(sorting) as Prisma.OpportunityStageUpdateOrderByWithRelationInput[]
  const orderBy = sorted.length > 0 ? sorted : [{ createdAt: 'desc' as const }]

  try {
    const [data, rowCount] = await db.$transaction([
      db.opportunityStageUpdate.findMany({
        where,
        ...(isExport ? {} : { skip: offset, take: perPage }),
        orderBy,
        include: COMMON_OPPORTUNITY_STAGE_UPDATE_INCLUDE
      }),
      db.opportunityStageUpdate.count({ where })
    ])

    return { data, rowCount }
  } catch (err: any) {
    logger.error(err, '[GET_DATA_TABLE_OPPORTUNITY_STAGE_UPDATES_ERROR]:')
    return { data: [], rowCount: 0 }
  }
}

export const getDataTableOpportunityStageUpdatesSvrClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(dataTableParamsSchema.extend({ opportunityCode: z.number() }))
  .action(async ({ ctx, parsedInput }) => {
    const { opportunityCode, ...params } = parsedInput
    return getDataTableOpportunityStageUpdatesSvr(ctx.dbCode, opportunityCode, params)
  })

export const upsertOpportunityStageUpdate = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(opportunityStageUpdateFormSchema.extend({ id: z.string().nullish() }))
  .action(async ({ ctx, parsedInput }) => {
    const { id, opportunityCode, newStageCode, remarks } = parsedInput
    const { dbCode, userCode, ability } = ctx
    const actionTag = 'UPSERT_OPPORTUNITY_STAGE_UPDATE'
    const isCreate = !id

    const requiredAction = isCreate ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT

    if (!ability?.can(requiredAction, PERMISSIONS_CODES.OPPORTUNITY_STAGE_UPDATES)) {
      return { status: 403, error: true, message: 'You are not allowed to do this!', action: actionTag }
    }

    //! prevStageCode is read from the opportunity, never from the client
    //! newStageCode only applies on create, an edit revises the remarks

    try {
      const opportunity = await db.opportunity.findFirst({ where: { code: opportunityCode, dbCode, deletedAt: null } })

      if (!opportunity) return { status: 404, error: true, message: 'Opportunity not found!', action: actionTag }

      //* the recorded stage change is history, only the remarks change
      if (!isCreate) {
        const stageUpdate = await db.opportunityStageUpdate.findFirst({ where: { id, opportunityCode } })

        if (!stageUpdate) return { status: 404, error: true, message: 'Stage update not found!', action: actionTag }

        const saved = await db.opportunityStageUpdate.update({
          where: { id: stageUpdate.id },
          data: { remarks, updatedBy: userCode },
          include: COMMON_OPPORTUNITY_STAGE_UPDATE_INCLUDE
        })

        return { status: 200, error: false, message: 'Stage update saved successfully!', action: actionTag, data: { stageUpdate: saved } }
      }

      if (opportunity.stageCode === newStageCode) {
        const message = 'New stage must be different from the current stage!'
        return { status: 400, error: true, message, action: actionTag, paths: [{ field: 'newStageCode', message }] }
      }

      const newStage = await db.refOpportunityStage.findFirst({ where: { code: newStageCode, deletedAt: null, isActive: true } })

      if (!newStage) {
        const message = 'Stage not found, pick another one'
        return { status: 400, error: true, message, action: actionTag, paths: [{ field: 'newStageCode', message }] }
      }

      //* closing stages fill the close date when it's blank
      const isClosing = newStage.status === 'WON' || newStage.status === 'LOST'

      const saved = await db.$transaction(async (tx) => {
        //* guarded on the stage read above, so a parallel update can't record the wrong previous stage
        const moved = await tx.opportunity.updateMany({
          where: { code: opportunity.code, stageCode: opportunity.stageCode },
          data: {
            stageCode: newStageCode,
            stageChangedAt: new Date(),
            ...(isClosing && !opportunity.actualCloseDate && { actualCloseDate: new Date() }),
            updatedBy: userCode
          }
        })

        if (moved.count === 0) throw new StageChangedError()

        return tx.opportunityStageUpdate.create({
          data: {
            opportunityCode: opportunity.code,
            prevStageCode: opportunity.stageCode,
            newStageCode,
            remarks,
            createdBy: userCode,
            updatedBy: userCode
          },
          include: COMMON_OPPORTUNITY_STAGE_UPDATE_INCLUDE
        })
      })

      return { status: 200, error: false, message: 'Stage updated successfully!', action: actionTag, data: { stageUpdate: saved } }
    } catch (err: any) {
      if (err instanceof StageChangedError) {
        return { status: 409, error: true, message: 'The stage changed meanwhile, refresh and try again!', action: actionTag }
      }

      logger.error(err, `[${actionTag}_ERROR]:`)
      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })
