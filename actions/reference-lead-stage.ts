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
import { refLeadStageFormSchema } from '@/schema/reference-lead-stage'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { withShowDeletedAllowed } from '@/lib/authorization'
import { getNextRefSortOrder, lockRefOrder } from '@/lib/references-model'

export async function getRefLeadStages() {
  try {
    return await db.refLeadStage.findMany({
      where: { deletedAt: null, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }]
    })
  } catch (err: any) {
    logger.error(err, '[GET_REF_LEAD_STAGES_ERROR]:')
    return []
  }
}

export const getRefLeadStagesClient = action.use(authenticationMiddleware).action(async () => getRefLeadStages())

export async function getRefLeadStageOptions(): Promise<FilterOption[]> {
  try {
    const entries = await db.refLeadStage.findMany({
      where: { deletedAt: null, isActive: true },
      select: { name: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }]
    })

    return entries.map(({ name }) => ({ label: name, value: name }))
  } catch (err: any) {
    logger.error(err, '[GET_REF_LEAD_STAGE_OPTIONS_ERROR]:')
    return []
  }
}

export async function getRefLeadStageByCode(code: string) {
  if (!code) return null

  try {
    return await db.refLeadStage.findUnique({ where: { code, deletedAt: null } })
  } catch (err: any) {
    logger.error(err, '[GET_REF_LEAD_STAGE_BY_CODE_ERROR]:')
    return null
  }
}

export async function getDataTableRefLeadStagesSvr(params: DataTableParams) {
  const { perPage, offset, globalFilter, sorting, columnFilters, isExport, isShowDeleted } = getDataTableParams(params)

  const modelName: keyof PModels = 'RefLeadStage'

  //* initialize where input
  //* soft-deleted rows stay out unless the Show Deleted toggle is on
  const where: Prisma.RefLeadStageWhereInput = { ...(isShowDeleted ? {} : { deletedAt: null }) }

  //* global filter
  if (globalFilter) {
    const filter = buildGlobalFilterWhere<typeof modelName>(globalFilter, {
      stringFields: ['code', 'name', 'description', 'color'],
      numericFields: ['sortOrder'],
      booleanFields: [{ field: 'isActive' }, { field: 'isDefault' }, { field: 'shouldCreateSapLead' }]
    })

    Object.assign(where, filter)
  }

  //* column filters
  if (columnFilters.length > 0) {
    const currentFilters = where.AND as Prisma.RefLeadStageWhereInput[]

    const filters = buildColumnFiltersWhere<typeof modelName>(columnFilters, {
      stringFields: [{ field: 'color', nullable: true }],
      booleanFields: [{ field: 'isActive' }, { field: 'isDefault' }, { field: 'shouldCreateSapLead' }],
      dateFields: [{ field: 'createdAt' }, { field: 'updatedAt' }]
    })

    where.AND = [...(currentFilters ?? []), ...filters]
  }

  //* initialize order input
  const orderBy = buildOrderBy<typeof modelName>(sorting) as Prisma.RefLeadStageOrderByWithRelationInput[]

  try {
    const [data, rowCount] = await db.$transaction([
      db.refLeadStage.findMany({ where, ...(isExport ? {} : { skip: offset, take: perPage }), orderBy }),
      db.refLeadStage.count({ where })
    ])

    return { data, rowCount }
  } catch (err: any) {
    logger.error(err, '[GET_DATA_TABLE_REF_LEAD_STAGES_ERROR]:')
    return { data: [], rowCount: 0 }
  }
}

export const getDataTableRefLeadStagesSvrClient = action
  .use(authenticationMiddleware)
  .inputSchema(dataTableParamsSchema)
  .action(async ({ ctx, parsedInput }) =>
    getDataTableRefLeadStagesSvr(withShowDeletedAllowed(ctx.ability, PERMISSIONS_CODES.REFERENCES, parsedInput))
  )

export const upsertRefLeadStage = action
  .use(authenticationMiddleware)
  .inputSchema(refLeadStageFormSchema.extend({ originalCode: z.string().nullish() }))
  .action(async ({ ctx, parsedInput }) => {
    const { originalCode, ...data } = parsedInput
    const { userCode, ability } = ctx
    const actionTag = 'UPSERT_REF_LEAD_STAGE'
    const isCreate = !originalCode

    const requiredAction = isCreate ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT

    if (!ability?.can(requiredAction, PERMISSIONS_CODES.REFERENCES)) {
      return { error: true, status: 403, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const existingRefLeadStage = await db.refLeadStage.findFirst({
        where: {
          code: data.code,
          ...(isCreate ? {} : { NOT: { code: originalCode } })
        }
      })

      //* check if existing
      //* `code` is @unique with no partial index, so a soft-deleted row still holds its code
      if (existingRefLeadStage) {
        const message = existingRefLeadStage.deletedAt ? 'Code belongs to a deleted stage. Restore it instead!' : 'Code already exists!'

        return { error: true, status: 401, message, action: actionTag, paths: [{ field: 'code', message }] }
      }

      //* update ref lead stage
      if (!isCreate) {
        const refLeadStage = await db.refLeadStage.findUnique({ where: { code: originalCode } })

        if (!refLeadStage) return { error: true, status: 404, message: 'Stage not found!', action: actionTag }

        //! the app reads a system stage's code, and none of them may create a sap lead
        if (refLeadStage.isSystem) {
          const paths = [
            data.code !== refLeadStage.code && { field: 'code', message: 'System stage codes cannot be changed' },
            data.shouldCreateSapLead && { field: 'shouldCreateSapLead', message: 'System stages cannot create a SAP lead' }
          ].filter((path): path is { field: string; message: string } => !!path)

          if (paths.length > 0) return { error: true, status: 403, message: paths[0].message, action: actionTag, paths }
        }

        const updatedRefLeadStage = await db.$transaction(async (tx) => {
          const refLeadStage = await tx.refLeadStage.update({
            where: { code: originalCode },
            data: { ...data, updatedBy: userCode }
          })

          //* if isDefault, update others to isDefault: false
          if (data.isDefault) {
            await tx.refLeadStage.updateMany({
              where: { isDefault: true, id: { not: refLeadStage.id } },
              data: { isDefault: false, updatedBy: userCode }
            })
          }

          return refLeadStage
        })

        return {
          status: 200,
          message: 'Stage updated successfully!',
          action: actionTag,
          data: { refLeadStage: updatedRefLeadStage }
        }
      }

      //* create ref lead stage
      const newRefLeadStage = await db.$transaction(async (tx) => {
        const refLeadStage = await tx.refLeadStage.create({
          data: {
            ...data,
            sortOrder: await getNextRefSortOrder('RefLeadStage', tx),
            createdBy: userCode,
            updatedBy: userCode
          }
        })

        //* if isDefault, update others to isDefault: false
        if (data.isDefault) {
          await tx.refLeadStage.updateMany({
            where: { isDefault: true, id: { not: refLeadStage.id } },
            data: { isDefault: false, updatedBy: userCode }
          })
        }

        return refLeadStage
      })

      return {
        status: 200,
        message: 'Stage created successfully!',
        action: actionTag,
        data: { refLeadStage: newRefLeadStage }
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

export const toggleDefaultRefLeadStage = action
  .use(authenticationMiddleware)
  .inputSchema(z.object({ code: z.string(), isDefault: z.boolean() }))
  .action(async ({ ctx, parsedInput }) => {
    const { code, isDefault } = parsedInput
    const actionTag = 'TOGGLE_DEFAULT_REF_LEAD_STAGE'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.EDIT, PERMISSIONS_CODES.REFERENCES)) {
      return { error: true, status: 403, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const refLeadStage = await db.refLeadStage.findUnique({ where: { code } })

      if (!refLeadStage) return { error: true, status: 404, message: 'Stage not found!', action: actionTag }

      //* a deleted row is invisible everywhere it would be offered, so it can never be the default
      if (refLeadStage.deletedAt) {
        return { error: true, status: 400, message: 'Deleted stages cannot be set as default!', action: actionTag }
      }

      const updatedRefLeadStage = await db.$transaction(async (tx) => {
        //* if isDefault, update others to isDefault: false
        if (isDefault) {
          await tx.refLeadStage.updateMany({
            where: { isDefault: true, id: { not: refLeadStage.id } },
            data: { isDefault: false, updatedBy: ctx.userCode }
          })
        }

        return tx.refLeadStage.update({ where: { code }, data: { isDefault, updatedBy: ctx.userCode } })
      })

      return {
        status: 200,
        message: isDefault ? 'Stage set as default successfully!' : 'Stage removed as default successfully!',
        action: actionTag,
        data: { refLeadStage: updatedRefLeadStage }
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

export const deleteRefLeadStage = action
  .use(authenticationMiddleware)
  .inputSchema(z.object({ code: z.string() }))
  .action(async ({ ctx, parsedInput }) => {
    const actionTag = 'DELETE_REF_LEAD_STAGE'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.DELETE, PERMISSIONS_CODES.REFERENCES)) {
      return { error: true, status: 403, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const refLeadStage = await db.refLeadStage.findUnique({ where: { code: parsedInput.code } })

      if (!refLeadStage) return { error: true, status: 404, message: 'Stage not found!', action: actionTag }

      if (refLeadStage.isSystem) return { error: true, status: 403, message: 'System stages cannot be deleted!', action: actionTag }

      await db.$transaction(async (tx) => {
        //! waits for a running reorder, so its entries can't change midway
        await lockRefOrder('RefLeadStage', tx)

        await tx.refLeadStage.update({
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

export const restoreRefLeadStage = action
  .use(authenticationMiddleware)
  .inputSchema(z.object({ code: z.string() }))
  .action(async ({ ctx, parsedInput }) => {
    const actionTag = 'RESTORE_REF_LEAD_STAGE'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.RESTORE, PERMISSIONS_CODES.REFERENCES)) {
      return { error: true, status: 403, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const refLeadStage = await db.refLeadStage.findUnique({ where: { code: parsedInput.code } })

      if (!refLeadStage) return { error: true, status: 404, message: 'Stage not found!', action: actionTag }

      await db.$transaction(async (tx) => {
        //! lock before the read, a second restore must see the first one
        const nextSortOrder = await getNextRefSortOrder('RefLeadStage', tx)
        const current = await tx.refLeadStage.findUnique({ where: { code: parsedInput.code }, select: { deletedAt: true } })

        //* only a deleted stage goes last, a live one keeps its place
        const sortOrder = current?.deletedAt ? nextSortOrder : undefined

        await tx.refLeadStage.update({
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
