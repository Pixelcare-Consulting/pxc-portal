'use server'

import z from 'zod'

import { logger } from '@/lib/logger'
import { DataTableParams, dataTableParamsSchema } from '@/schema/data-table'
import { buildColumnFiltersWhere, buildGlobalFilterWhere, buildOrderBy, getDataTableParams } from '@/lib/data-table'
import { PModels } from '@/types/prisma'
import db from '@/lib/db'
import { action, authenticationMiddleware } from '@/lib/safe-action'
import { Prisma } from '@/prisma/generated/client'
import { FilterOption } from '@/types/data-table'
import { refOpportunityStageFormSchema } from '@/schema/reference-opportunity-stage'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { withShowDeletedAllowed } from '@/lib/authorization'
import { getNextRefSortOrder, lockRefOrder } from '@/lib/references-model'

export async function getRefOpportunityStages() {
  try {
    return await db.refOpportunityStage.findMany({
      where: { deletedAt: null, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }]
    })
  } catch (err: any) {
    logger.error(err, '[GET_REF_OPPORTUNITY_STAGES_ERROR]:')
    return []
  }
}

export const getRefOpportunityStagesClient = action.use(authenticationMiddleware).action(async () => getRefOpportunityStages())

export async function getRefOpportunityStageOptions(): Promise<FilterOption[]> {
  try {
    const entries = await db.refOpportunityStage.findMany({
      where: { deletedAt: null, isActive: true },
      select: { name: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }]
    })

    return entries.map(({ name }) => ({ label: name, value: name }))
  } catch (err: any) {
    logger.error(err, '[GET_REF_OPPORTUNITY_STAGE_OPTIONS_ERROR]:')
    return []
  }
}

export async function getRefOpportunityStageByCode(code: string) {
  if (!code) return null

  try {
    return await db.refOpportunityStage.findUnique({ where: { code, deletedAt: null } })
  } catch (err: any) {
    logger.error(err, '[GET_REF_OPPORTUNITY_STAGE_BY_CODE_ERROR]:')
    return null
  }
}

export async function getDataTableRefOpportunityStagesSvr(params: DataTableParams) {
  const { perPage, offset, globalFilter, sorting, columnFilters, isExport, isShowDeleted } = getDataTableParams(params)

  const modelName: keyof PModels = 'RefOpportunityStage'

  //* initialize where input
  //* soft-deleted rows stay out unless the Show Deleted toggle is on
  const where: Prisma.RefOpportunityStageWhereInput = { ...(isShowDeleted ? {} : { deletedAt: null }) }

  //* global filter
  if (globalFilter) {
    const filter = buildGlobalFilterWhere<typeof modelName>(globalFilter, {
      stringFields: ['code', 'name', 'description', 'color'],
      numericFields: ['sortOrder', 'probability'],
      booleanFields: [{ field: 'isActive' }, { field: 'isDefault' }]
    })

    Object.assign(where, filter)
  }

  //* column filters
  if (columnFilters.length > 0) {
    const currentFilters = where.AND as Prisma.RefOpportunityStageWhereInput[]

    const filters = buildColumnFiltersWhere<typeof modelName>(columnFilters, {
      stringFields: [{ field: 'color', nullable: true }, { field: 'status' }],
      numericFields: [{ field: 'probability' }],
      booleanFields: [{ field: 'isActive' }, { field: 'isDefault' }],
      dateFields: [{ field: 'createdAt' }, { field: 'updatedAt' }]
    })

    where.AND = [...(currentFilters ?? []), ...filters]
  }

  //* initialize order input
  const orderBy = buildOrderBy<typeof modelName>(sorting) as Prisma.RefOpportunityStageOrderByWithRelationInput[]

  try {
    const [data, rowCount] = await db.$transaction([
      db.refOpportunityStage.findMany({ where, ...(isExport ? {} : { skip: offset, take: perPage }), orderBy }),
      db.refOpportunityStage.count({ where })
    ])

    return { data, rowCount }
  } catch (err: any) {
    logger.error(err, '[GET_DATA_TABLE_REF_OPPORTUNITY_STAGES_ERROR]:')
    return { data: [], rowCount: 0 }
  }
}

export const getDataTableRefOpportunityStagesSvrClient = action
  .use(authenticationMiddleware)
  .inputSchema(dataTableParamsSchema)
  .action(async ({ ctx, parsedInput }) =>
    getDataTableRefOpportunityStagesSvr(withShowDeletedAllowed(ctx.ability, PERMISSIONS_CODES.REFERENCES, parsedInput))
  )

export const upsertRefOpportunityStage = action
  .use(authenticationMiddleware)
  .inputSchema(refOpportunityStageFormSchema.extend({ originalCode: z.string().nullish() }))
  .action(async ({ ctx, parsedInput }) => {
    const { originalCode, ...data } = parsedInput
    const { userCode, ability } = ctx
    const actionTag = 'UPSERT_REF_OPPORTUNITY_STAGE'
    const isCreate = !originalCode

    const requiredAction = isCreate ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT

    if (!ability?.can(requiredAction, PERMISSIONS_CODES.REFERENCES)) {
      return { error: true, status: 403, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const existingRefOpportunityStage = await db.refOpportunityStage.findFirst({
        where: {
          code: data.code,
          ...(isCreate ? {} : { NOT: { code: originalCode } })
        }
      })

      //* check if existing
      //* `code` is @unique with no partial index, so a soft-deleted row still holds its code
      if (existingRefOpportunityStage) {
        const message = existingRefOpportunityStage.deletedAt
          ? 'Code belongs to a deleted stage. Restore it instead!'
          : 'Code already exists!'

        return { error: true, status: 401, message, action: actionTag, paths: [{ field: 'code', message }] }
      }

      //* update ref opportunity stage
      if (!isCreate) {
        const refOpportunityStage = await db.refOpportunityStage.findUnique({ where: { code: originalCode } })

        if (!refOpportunityStage) return { error: true, status: 404, message: 'Stage not found!', action: actionTag }

        //! the app reads a system stage's code, status and probability, so they stay fixed
        if (refOpportunityStage.isSystem) {
          const paths = [
            data.code !== refOpportunityStage.code && { field: 'code', message: 'System stage codes cannot be changed' },
            data.status !== refOpportunityStage.status && { field: 'status', message: 'System stage status cannot be changed' },
            data.probability !== refOpportunityStage.probability && { field: 'probability', message: 'System stage probability cannot be changed' }
          ].filter((path): path is { field: string; message: string } => !!path)

          if (paths.length > 0) return { error: true, status: 403, message: 'System stages are locked!', action: actionTag, paths }
        }

        const updatedRefOpportunityStage = await db.$transaction(async (tx) => {
          const refOpportunityStage = await tx.refOpportunityStage.update({
            where: { code: originalCode },
            data: { ...data, updatedBy: userCode }
          })

          //* if isDefault, update others to isDefault: false
          if (data.isDefault) {
            await tx.refOpportunityStage.updateMany({
              where: { isDefault: true, id: { not: refOpportunityStage.id } },
              data: { isDefault: false, updatedBy: userCode }
            })
          }

          return refOpportunityStage
        })

        return {
          status: 200,
          message: 'Stage updated successfully!',
          action: actionTag,
          data: { refOpportunityStage: updatedRefOpportunityStage }
        }
      }

      //* create ref opportunity stage
      const newRefOpportunityStage = await db.$transaction(async (tx) => {
        const refOpportunityStage = await tx.refOpportunityStage.create({
          data: {
            ...data,
            sortOrder: await getNextRefSortOrder('RefOpportunityStage', tx),
            createdBy: userCode,
            updatedBy: userCode
          }
        })

        //* if isDefault, update others to isDefault: false
        if (data.isDefault) {
          await tx.refOpportunityStage.updateMany({
            where: { isDefault: true, id: { not: refOpportunityStage.id } },
            data: { isDefault: false, updatedBy: userCode }
          })
        }

        return refOpportunityStage
      })

      return {
        status: 200,
        message: 'Stage created successfully!',
        action: actionTag,
        data: { refOpportunityStage: newRefOpportunityStage }
      }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)

      return {
        error: true,
        status: 500,
        message: err instanceof Error ? err.message : 'Something went wrong!',
        action: actionTag
      }
    }
  })

export const toggleDefaultRefOpportunityStage = action
  .use(authenticationMiddleware)
  .inputSchema(z.object({ code: z.string(), isDefault: z.boolean() }))
  .action(async ({ ctx, parsedInput }) => {
    const { code, isDefault } = parsedInput
    const actionTag = 'TOGGLE_DEFAULT_REF_OPPORTUNITY_STAGE'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.EDIT, PERMISSIONS_CODES.REFERENCES)) {
      return { error: true, status: 403, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const refOpportunityStage = await db.refOpportunityStage.findUnique({ where: { code } })

      if (!refOpportunityStage) return { error: true, status: 404, message: 'Stage not found!', action: actionTag }

      //* a deleted row is invisible everywhere it would be offered, so it can never be the default
      if (refOpportunityStage.deletedAt) {
        return { error: true, status: 400, message: 'Deleted stages cannot be set as default!', action: actionTag }
      }

      const updatedRefOpportunityStage = await db.$transaction(async (tx) => {
        //* if isDefault, update others to isDefault: false
        if (isDefault) {
          await tx.refOpportunityStage.updateMany({
            where: { isDefault: true, id: { not: refOpportunityStage.id } },
            data: { isDefault: false, updatedBy: ctx.userCode }
          })
        }

        return tx.refOpportunityStage.update({ where: { code }, data: { isDefault, updatedBy: ctx.userCode } })
      })

      return {
        status: 200,
        message: isDefault ? 'Stage set as default successfully!' : 'Stage removed as default successfully!',
        action: actionTag,
        data: { refOpportunityStage: updatedRefOpportunityStage }
      }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)

      return {
        status: 500,
        error: true,
        message: err instanceof Error ? err.message : 'Something went wrong!',
        action: actionTag
      }
    }
  })

export const deleteRefOpportunityStage = action
  .use(authenticationMiddleware)
  .inputSchema(z.object({ code: z.string() }))
  .action(async ({ ctx, parsedInput }) => {
    const actionTag = 'DELETE_REF_OPPORTUNITY_STAGE'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.DELETE, PERMISSIONS_CODES.REFERENCES)) {
      return { error: true, status: 403, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const refOpportunityStage = await db.refOpportunityStage.findUnique({ where: { code: parsedInput.code } })

      if (!refOpportunityStage) return { error: true, status: 404, message: 'Stage not found!', action: actionTag }

      if (refOpportunityStage.isSystem) return { error: true, status: 403, message: 'System stages cannot be deleted!', action: actionTag }

      await db.$transaction(async (tx) => {
        //! waits for a running reorder, so its entries can't change midway
        await lockRefOrder('RefOpportunityStage', tx)

        await tx.refOpportunityStage.update({
          where: { code: parsedInput.code },
          data: { deletedAt: new Date(), deletedBy: ctx.userCode }
        })
      })

      return { status: 200, message: 'Stage deleted successfully!', action: actionTag }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)

      return {
        status: 500,
        error: true,
        message: err instanceof Error ? err.message : 'Something went wrong!',
        action: actionTag
      }
    }
  })

export const restoreRefOpportunityStage = action
  .use(authenticationMiddleware)
  .inputSchema(z.object({ code: z.string() }))
  .action(async ({ ctx, parsedInput }) => {
    const actionTag = 'RESTORE_REF_OPPORTUNITY_STAGE'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.RESTORE, PERMISSIONS_CODES.REFERENCES)) {
      return { error: true, status: 403, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const refOpportunityStage = await db.refOpportunityStage.findUnique({ where: { code: parsedInput.code } })

      if (!refOpportunityStage) return { error: true, status: 404, message: 'Stage not found!', action: actionTag }

      await db.$transaction(async (tx) => {
        //! lock before the read, a second restore must see the first one
        const nextSortOrder = await getNextRefSortOrder('RefOpportunityStage', tx)
        const current = await tx.refOpportunityStage.findUnique({ where: { code: parsedInput.code }, select: { deletedAt: true } })

        //* only a deleted stage goes last, a live one keeps its place
        const sortOrder = current?.deletedAt ? nextSortOrder : undefined

        await tx.refOpportunityStage.update({
          where: { code: parsedInput.code },
          data: { deletedAt: null, deletedBy: null, sortOrder, updatedBy: ctx.userCode }
        })
      })

      return { status: 200, message: 'Stage restored successfully!', action: actionTag }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)

      return {
        status: 500,
        error: true,
        message: err instanceof Error ? err.message : 'Something went wrong!',
        action: actionTag
      }
    }
  })
