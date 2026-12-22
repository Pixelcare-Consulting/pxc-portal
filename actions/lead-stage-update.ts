'use server'

import z from 'zod'

import { logger } from '@/lib/logger'
import { DataTableParams, dataTableParamsSchema } from '@/schema/data-table'
import { buildColumnFiltersWhere, buildGlobalFilterWhere, buildOrderBy, getDataTableParams } from '@/lib/data-table'
import { PModels } from '@/types/prisma'
import db from '@/lib/db'
import { action, authenticationMiddleware, tenantMiddleware } from '@/lib/safe-action'
import { Prisma } from '@/prisma/generated/client'
import { leadStageUpdateFormSchema } from '@/schema/stage-update'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { LEAD_SAP_TRANSACTION_TIMEOUT, LEAD_STAGE_CODES } from '@/constants/lead'
import { createSapLead, SapCallError, undoSapLead } from '@/lib/sap/business-partner'

const COMMON_LEAD_STAGE_UPDATE_INCLUDE = {
  prevStage: true,
  newStage: true,
  createdByUser: { select: { code: true, name: true } },
  updatedByUser: { select: { code: true, name: true } }
} satisfies Prisma.LeadStageUpdateInclude

export type LeadStageUpdateWithInclude = Prisma.LeadStageUpdateGetPayload<{
  include: typeof COMMON_LEAD_STAGE_UPDATE_INCLUDE
}>

//* the lead moved between the read and the write
class StageChangedError extends Error {}

export async function getLeadStageUpdateById(dbCode: string, id?: string | null) {
  if (!id) return null

  try {
    //* another company's entry reads as missing
    return await db.leadStageUpdate.findFirst({
      where: { id, lead: { dbCode } },
      include: COMMON_LEAD_STAGE_UPDATE_INCLUDE
    })
  } catch (err: any) {
    logger.error(err, '[GET_LEAD_STAGE_UPDATE_BY_ID_ERROR]:')
    return null
  }
}

export const getLeadStageUpdateByIdClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(z.object({ id: z.string().nullish() }))
  .action(async ({ ctx, parsedInput }) => getLeadStageUpdateById(ctx.dbCode, parsedInput.id))

export async function getDataTableLeadStageUpdatesSvr(dbCode: string, leadCode: number, params: DataTableParams) {
  const { perPage, offset, globalFilter, sorting, columnFilters, isExport, isShowDeleted } = getDataTableParams(params)

  const modelName: keyof PModels = 'LeadStageUpdate'

  //* initialize where input
  //* scoped to one lead of the session's company
  const where: Prisma.LeadStageUpdateWhereInput = {
    leadCode,
    lead: { dbCode },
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
    const currentFilters = where.AND as Prisma.LeadStageUpdateWhereInput[]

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
  const sorted = buildOrderBy<typeof modelName>(sorting) as Prisma.LeadStageUpdateOrderByWithRelationInput[]
  const orderBy = sorted.length > 0 ? sorted : [{ createdAt: 'desc' as const }]

  try {
    const [data, rowCount] = await db.$transaction([
      db.leadStageUpdate.findMany({
        where,
        ...(isExport ? {} : { skip: offset, take: perPage }),
        orderBy,
        include: COMMON_LEAD_STAGE_UPDATE_INCLUDE
      }),
      db.leadStageUpdate.count({ where })
    ])

    return { data, rowCount }
  } catch (err: any) {
    logger.error(err, '[GET_DATA_TABLE_LEAD_STAGE_UPDATES_ERROR]:')
    return { data: [], rowCount: 0 }
  }
}

export const getDataTableLeadStageUpdatesSvrClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(dataTableParamsSchema.extend({ leadCode: z.number() }))
  .action(async ({ ctx, parsedInput }) => {
    const { leadCode, ...params } = parsedInput
    return getDataTableLeadStageUpdatesSvr(ctx.dbCode, leadCode, params)
  })

export const upsertLeadStageUpdate = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(leadStageUpdateFormSchema.extend({ id: z.string().nullish() }))
  .action(async ({ ctx, parsedInput }) => {
    const { id, leadCode, newStageCode, remarks } = parsedInput
    const { dbCode, userCode, ability } = ctx
    const actionTag = 'UPSERT_LEAD_STAGE_UPDATE'
    const isCreate = !id

    const requiredAction = isCreate ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT

    if (!ability?.can(requiredAction, PERMISSIONS_CODES.LEAD_STAGE_UPDATES)) {
      return { status: 403, error: true, message: 'You are not allowed to do this!', action: actionTag }
    }

    //! prevStageCode is read from the lead, never from the client
    //! newStageCode only applies on create, an edit revises the remarks

    //* set once sap made the lead, so a failed commit can remove it
    let createdCardCode: string | null = null

    try {
      const lead = await db.lead.findFirst({ where: { code: leadCode, dbCode, deletedAt: null } })

      if (!lead) return { status: 404, error: true, message: 'Lead not found!', action: actionTag }

      //* the recorded stage change is history, only the remarks change
      if (!isCreate) {
        const stageUpdate = await db.leadStageUpdate.findFirst({ where: { id, leadCode } })

        if (!stageUpdate) return { status: 404, error: true, message: 'Stage update not found!', action: actionTag }

        const saved = await db.leadStageUpdate.update({
          where: { id: stageUpdate.id },
          data: { remarks, updatedBy: userCode },
          include: COMMON_LEAD_STAGE_UPDATE_INCLUDE
        })

        return {
          status: 200,
          error: false,
          message: 'Stage update saved successfully!',
          action: actionTag,
          data: { stageUpdate: saved, cardCode: lead.cardCode }
        }
      }

      //* a converted lead is read-only, and only convert to customer sets that stage
      if (isCreate && lead.convertedAt) return { status: 400, error: true, message: 'Converted leads cannot change stage!', action: actionTag } // prettier-ignore

      if (newStageCode === LEAD_STAGE_CODES.CONVERTED) {
        const message = 'Use Convert to Customer instead'
        return { status: 400, error: true, message, action: actionTag, paths: [{ field: 'newStageCode', message }] }
      }

      if (lead.stageCode === newStageCode) {
        const message = 'New stage must be different from the current stage!'
        return { status: 400, error: true, message, action: actionTag, paths: [{ field: 'newStageCode', message }] }
      }

      const newStage = await db.refLeadStage.findFirst({ where: { code: newStageCode, deletedAt: null, isActive: true } })

      if (!newStage) {
        const message = 'Stage not found, pick another one'
        return { status: 400, error: true, message, action: actionTag, paths: [{ field: 'newStageCode', message }] }
      }

      const shouldCreateSapLead = newStage.shouldCreateSapLead && !lead.cardCode

      const saved = await db.$transaction(
        async (tx) => {
          //* guarded on the stage read above, so a parallel update can't record the wrong previous stage
          //! runs first, its row lock keeps a second tab from creating another sap lead
          const moved = await tx.lead.updateMany({
            where: { code: lead.code, stageCode: lead.stageCode, cardCode: lead.cardCode, convertedAt: null, deletedAt: null },
            data: { stageCode: newStageCode, stageChangedAt: new Date(), updatedBy: userCode }
          })

          if (moved.count === 0) throw new StageChangedError()

          const stageUpdate = await tx.leadStageUpdate.create({
            data: {
              leadCode: lead.code,
              prevStageCode: lead.stageCode,
              newStageCode,
              remarks,
              createdBy: userCode,
              updatedBy: userCode
            },
            include: COMMON_LEAD_STAGE_UPDATE_INCLUDE
          })

          if (!shouldCreateSapLead) return stageUpdate

          //* read again, a rename may have landed before the lock
          const { name } = await tx.lead.findUniqueOrThrow({ where: { code: lead.code }, select: { name: true } })

          const sapLead = await createSapLead(dbCode, name)
          if (!sapLead.ok) throw new SapCallError(sapLead.message)

          createdCardCode = sapLead.cardCode

          await tx.lead.update({ where: { code: lead.code }, data: { cardCode: sapLead.cardCode } })

          return stageUpdate
        },
        { timeout: LEAD_SAP_TRANSACTION_TIMEOUT }
      )

      return {
        status: 200,
        error: false,
        message: shouldCreateSapLead ? 'Stage updated and lead created in SAP!' : 'Stage updated successfully!',
        action: actionTag,
        data: { stageUpdate: saved, cardCode: createdCardCode ?? lead.cardCode }
      }
    } catch (err: any) {
      if (err instanceof StageChangedError) {
        return { status: 409, error: true, message: 'The stage changed meanwhile, refresh and try again!', action: actionTag }
      }

      if (err instanceof SapCallError) return { status: 502, error: true, message: err.message, action: actionTag }

      logger.error(err, `[${actionTag}_ERROR]:`)

      //* sap made the lead but postgres did not commit, so remove it
      const sapCardCode = createdCardCode as string | null

      if (sapCardCode) {
        const isUndone = await undoSapLead(dbCode, sapCardCode, actionTag)

        const message = isUndone
          ? 'Could not save the stage, the SAP lead was removed. Please try again.'
          : `Could not save the stage, and SAP lead ${sapCardCode} could not be removed. Delete it in SAP before trying again.`

        return { status: 500, error: true, message, action: actionTag }
      }
      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })
