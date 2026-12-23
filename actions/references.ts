'use server'

import z from 'zod'
import { action, authenticationMiddleware } from '@/lib/safe-action'

import { logger } from '@/lib/logger'
import { getNextRefSortOrder, getRefCommonModel, getRefOrderModel, lockRefOrder, REF_UNCOMMON_COUNTERS } from '@/lib/references-model'
import { refCommonFormSchema, refOrderParamsSchema, refParamsSchema, reorderReferencesSchema } from '@/schema/references'
import {
  RefCommonKey,
  RefCommonOrderByWithRelationInput,
  RefCommonWhereInput,
  RefKey,
  RefOrderEntry,
  RefUncommonKey
} from '@/types/references'
import { DataTableParams, dataTableParamsSchema } from '@/schema/data-table'
import { buildColumnFiltersWhere, buildGlobalFilterWhere, getDataTableParams } from '@/lib/data-table'
import { PModels } from '@/types/prisma'
import { REF_COMMON_MAPPING, REF_COMMON_MODULE, REF_DEFAULT_COMMON_MODEL, REF_UNCOMMON_MAPPING } from '@/constants/references'
import db from '@/lib/db'
import { FilterOption } from '@/types/data-table'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { withShowDeletedAllowed } from '@/lib/authorization'

export async function getRefCommons(key: RefCommonKey) {
  try {
    const model = getRefCommonModel(key)

    return await model.findMany({
      where: { deletedAt: null, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }]
    })
  } catch (err: any) {
    logger.error(err, `[GET_REF_COMMONS_ERROR]: ${key}`)
    return []
  }
}

export const getRefCommonsClient = action
  .use(authenticationMiddleware)
  .inputSchema(refParamsSchema)
  .action(async ({ parsedInput: { key } }) => getRefCommons(key))

export async function getRefCommonOptions(key: RefCommonKey): Promise<FilterOption[]> {
  try {
    const model = getRefCommonModel(key)

    const entries = await model.findMany({
      where: { deletedAt: null, isActive: true },
      select: { name: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }]
    })

    return entries.map(({ name }) => ({ label: name, value: name }))
  } catch (err: any) {
    logger.error(err, `[GET_REF_COMMON_OPTIONS_ERROR]: ${key}`)
    return []
  }
}

export async function getRefCommonByCode(code: string, key: RefCommonKey) {
  if (!code) return null

  try {
    const model = getRefCommonModel(key)

    return await model.findUnique({ where: { code, deletedAt: null } })
  } catch (err: any) {
    logger.error(err, `[GET_REF_COMMON_BY_CODE_ERROR]: ${key}`)
    return null
  }
}

//* entry count per reference, keyed by `url`, the one identifier common and uncommon references share
//* counts what the reference's data table shows by default, so the hub badge agrees with the row count behind it
export async function getRefCounts(): Promise<Record<string, number>> {
  try {
    //* one round trip for every common model rather than a query per hub card
    const commonCounts = await db.$transaction(REF_COMMON_MODULE.map((key) => getRefCommonModel(key).count({ where: { deletedAt: null } })))

    const counts = Object.fromEntries(REF_COMMON_MODULE.map((key, index) => [REF_COMMON_MAPPING[key].url, commonCounts[index]]))

    //* empty until the first uncommon reference registers its counter
    const uncommonEntries = Object.entries(REF_UNCOMMON_COUNTERS) as [RefUncommonKey, () => Promise<number>][]

    if (uncommonEntries.length > 0) {
      const uncommonCounts = await Promise.all(uncommonEntries.map(([, countUncommon]) => countUncommon()))

      uncommonEntries.forEach(([key], index) => {
        counts[REF_UNCOMMON_MAPPING[key].url] = uncommonCounts[index]
      })
    }

    return counts
  } catch (err: any) {
    logger.error(err, '[GET_REF_COUNTS_ERROR]:')

    //* a missing count falls back to a card with no badge, never a broken hub
    return {}
  }
}

export const getRefCountsClient = action.use(authenticationMiddleware).action(async () => getRefCounts())

//* null on error, so the dialog shows Retry, not an empty list
export async function getRefOrderEntries(key: RefKey): Promise<RefOrderEntry[] | null> {
  try {
    return await getRefOrderModel(key).findMany({
      where: { deletedAt: null },
      select: { code: true, name: true, color: true, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }]
    })
  } catch (err: any) {
    logger.error(err, `[GET_REF_ORDER_ENTRIES_ERROR]: ${key}`)
    return null
  }
}

export const getRefOrderEntriesClient = action
  .use(authenticationMiddleware)
  .inputSchema(refOrderParamsSchema)
  .action(async ({ ctx, parsedInput: { key } }) => {
    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.EDIT, PERMISSIONS_CODES.REFERENCES)) return null
    return getRefOrderEntries(key)
  })

export const reorderReferences = action
  .use(authenticationMiddleware)
  .inputSchema(reorderReferencesSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { key, codes } = parsedInput
    const actionTag = 'REORDER_REFERENCES'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.EDIT, PERMISSIONS_CODES.REFERENCES)) {
      return { error: true, status: 403, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const isChanged = await db.$transaction(async (tx) => {
        const model = getRefOrderModel(key, tx)

        //! lock before the read, so a second save or a create waits and sees settled numbers
        await lockRefOrder(key, tx)

        const current = await model.findMany({ where: { deletedAt: null }, select: { code: true, sortOrder: true } })

        //* entries added, deleted or restored meanwhile, write nothing
        const currentCodes = new Set(current.map(({ code }) => code))
        if (current.length !== codes.length || codes.some((code) => !currentCodes.has(code))) return true

        const currentOrder = new Map(current.map(({ code, sortOrder }) => [code, sortOrder]))

        //* only rows that moved, in code order
        const moved = codes
          .map((code, index) => ({ code, sortOrder: index + 1 }))
          .filter(({ code, sortOrder }) => currentOrder.get(code) !== sortOrder)
          .sort((a, b) => a.code.localeCompare(b.code))

        for (const { code, sortOrder } of moved) {
          await model.update({ where: { code }, data: { sortOrder, updatedBy: ctx.userCode } })
        }

        return false
      })

      if (isChanged) {
        return { error: true, status: 409, message: 'The entries changed meanwhile, reopen this dialog and try again!', action: actionTag }
      }

      return { status: 200, message: 'Order updated successfully!', action: actionTag }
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

export async function getDataTableRefCommonsSvr(key: RefCommonKey, params: DataTableParams) {
  const { perPage, offset, globalFilter, sorting, columnFilters, isExport, isShowDeleted } = getDataTableParams(params)

  const modelName: keyof PModels = REF_DEFAULT_COMMON_MODEL

  //* initialize where input
  //* soft-deleted rows stay out unless the Show Deleted toggle is on
  const where: RefCommonWhereInput = { ...(isShowDeleted ? {} : { deletedAt: null }) }

  //* global filter
  if (globalFilter) {
    const filter = buildGlobalFilterWhere<typeof modelName>(globalFilter, {
      stringFields: ['code', 'name', 'description', 'color'],
      numericFields: ['sortOrder'],
      booleanFields: [{ field: 'isActive' }, { field: 'isDefault' }]
    })

    Object.assign(where, filter)
  }

  //* column filters
  if (columnFilters.length > 0) {
    const currentFilters = where.AND as RefCommonWhereInput[]

    const filters = buildColumnFiltersWhere<typeof modelName>(columnFilters, {
      stringFields: [{ field: 'color', nullable: true }],
      booleanFields: [{ field: 'isActive' }, { field: 'isDefault' }],
      dateFields: [{ field: 'createdAt' }, { field: 'updatedAt' }]
    })

    where.AND = [...(currentFilters ?? []), ...filters]
  }

  //* initialize order input
  const orderBy: RefCommonOrderByWithRelationInput[] = sorting.map(({ id, desc }) => ({ [id]: desc ? 'desc' : 'asc' }))

  try {
    const model = getRefCommonModel(key)

    const [data, rowCount] = await db.$transaction([
      model.findMany({ where, ...(isExport ? {} : { skip: offset, take: perPage }), orderBy }),
      model.count({ where })
    ])

    return { data, rowCount }
  } catch (err: any) {
    logger.error(err, `[GET_DATA_TABLE_REF_COMMONS_ERROR]: ${key}`)
    return { data: [], rowCount: 0 }
  }
}

export const getDataTableRefCommonsSvrClient = action
  .use(authenticationMiddleware)
  .inputSchema(dataTableParamsSchema.extend(refParamsSchema.shape))
  .action(async ({ ctx, parsedInput: { key, ...params } }) =>
    getDataTableRefCommonsSvr(key, withShowDeletedAllowed(ctx.ability, PERMISSIONS_CODES.REFERENCES, params))
  )

export const upsertRefCommon = action
  .use(authenticationMiddleware)
  .inputSchema(refCommonFormSchema.extend(refParamsSchema.shape).extend({ originalCode: z.string().nullish() }))
  .action(async ({ ctx, parsedInput }) => {
    const { key, originalCode, ...data } = parsedInput
    const { userCode, ability } = ctx
    const actionTag = 'UPSERT_REF_COMMON'
    const isCreate = !originalCode

    const requiredAction = isCreate ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT

    if (!ability?.can(requiredAction, PERMISSIONS_CODES.REFERENCES)) {
      return { error: true, status: 403, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const model = getRefCommonModel(key)

      const existingRefCommon = await model.findFirst({
        where: {
          code: data.code,
          ...(!isCreate && { NOT: { code: originalCode } })
        }
      })

      //* check if existing
      //* `code` is @unique with no partial index, so a soft-deleted row still holds its code
      if (existingRefCommon) {
        const message = existingRefCommon.deletedAt ? `Code belongs to a deleted reference. Restore it instead!` : 'Code already exists!'

        return { error: true, status: 401, message, action: actionTag, paths: [{ field: 'code', message }] }
      }

      //* update ref-common
      if (!isCreate) {
        const refCommon = await model.findUnique({ where: { code: originalCode } })

        if (!refCommon) return { error: true, status: 404, message: 'Reference not found!', action: actionTag }

        //! the app reads a system reference's code, so it stays fixed
        if (refCommon.isSystem && data.code !== refCommon.code) {
          const message = 'System reference codes cannot be changed'
          return { error: true, status: 403, message, action: actionTag, paths: [{ field: 'code', message }] }
        }

        const updatedRefCommon = await db.$transaction(async (tx) => {
          const txModel = getRefCommonModel(key, tx)

          const refCommon = await txModel.update({ where: { code: originalCode }, data: { ...data, updatedBy: userCode } })

          //* if isDefault, update others to isDefault: false
          if (data.isDefault) {
            await txModel.updateMany({
              where: { isDefault: true, id: { not: refCommon.id } },
              data: { isDefault: false, updatedBy: userCode }
            })
          }

          return refCommon
        })

        return {
          status: 200,
          message: 'Reference updated successfully!',
          action: actionTag,
          data: { refCommon: updatedRefCommon }
        }
      }

      //* create ref-common
      const newRefCommon = await db.$transaction(async (tx) => {
        const txModel = getRefCommonModel(key, tx)

        const refCommon = await txModel.create({
          data: {
            ...data,
            sortOrder: await getNextRefSortOrder(key, tx),
            createdBy: userCode,
            updatedBy: userCode
          }
        })

        //* if isDefault, update others to isDefault: false
        if (data.isDefault) {
          await txModel.updateMany({
            where: { isDefault: true, id: { not: refCommon.id } },
            data: { isDefault: false, updatedBy: userCode }
          })
        }

        return refCommon
      })

      return { status: 200, message: 'Reference created successfully!', action: actionTag, data: { refCommon: newRefCommon } }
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

export const toggleDefaultRefCommon = action
  .use(authenticationMiddleware)
  .inputSchema(z.object({ code: z.string(), isDefault: z.boolean() }).extend(refParamsSchema.shape))
  .action(async ({ ctx, parsedInput }) => {
    const { key, code, isDefault } = parsedInput
    const actionTag = 'TOGGLE_DEFAULT_REF_COMMON'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.EDIT, PERMISSIONS_CODES.REFERENCES)) {
      return { error: true, status: 403, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const model = getRefCommonModel(key)

      const refCommon = await model.findUnique({ where: { code } })

      if (!refCommon) return { error: true, status: 404, message: 'Reference not found!', action: actionTag }

      //* a deleted row is invisible everywhere it would be offered, so it can never be the default
      if (refCommon.deletedAt) {
        return { error: true, status: 400, message: 'Deleted references cannot be set as default!', action: actionTag }
      }

      const updatedRefCommon = await db.$transaction(async (tx) => {
        const txModel = getRefCommonModel(key, tx)

        //* if isDefault, update others to isDefault: false
        if (isDefault) {
          await txModel.updateMany({
            where: { isDefault: true, id: { not: refCommon.id } },
            data: { isDefault: false, updatedBy: ctx.userCode }
          })
        }

        return txModel.update({ where: { code }, data: { isDefault, updatedBy: ctx.userCode } })
      })

      return {
        status: 200,
        message: isDefault ? 'Reference set as default successfully!' : 'Reference removed as default successfully!',
        action: actionTag,
        data: { refCommon: updatedRefCommon }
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

export const deleteRefCommon = action
  .use(authenticationMiddleware)
  .inputSchema(z.object({ code: z.string() }).extend(refParamsSchema.shape))
  .action(async ({ ctx, parsedInput }) => {
    const actionTag = 'DELETE_REF_COMMON'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.DELETE, PERMISSIONS_CODES.REFERENCES)) {
      return { error: true, status: 403, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const model = getRefCommonModel(parsedInput.key)

      const refCommon = await model.findUnique({ where: { code: parsedInput.code } })

      if (!refCommon) return { error: true, status: 404, message: 'Reference not found!', action: actionTag }

      if (refCommon.isSystem) return { error: true, status: 403, message: 'System references cannot be deleted!', action: actionTag }

      await db.$transaction(async (tx) => {
        //! waits for a running reorder, so its entries can't change midway
        await lockRefOrder(parsedInput.key, tx)

        await getRefCommonModel(parsedInput.key, tx).update({
          where: { code: parsedInput.code },
          data: { deletedAt: new Date(), deletedBy: ctx.userCode }
        })
      })

      return { status: 200, message: 'Reference deleted successfully!', action: actionTag }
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

export const restoreRefCommon = action
  .use(authenticationMiddleware)
  .inputSchema(z.object({ code: z.string() }).extend(refParamsSchema.shape))
  .action(async ({ ctx, parsedInput }) => {
    const actionTag = 'RESTORE_REF_COMMON'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.RESTORE, PERMISSIONS_CODES.REFERENCES)) {
      return { error: true, status: 403, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      const model = getRefCommonModel(parsedInput.key)

      const refCommon = await model.findUnique({ where: { code: parsedInput.code } })

      if (!refCommon) return { error: true, status: 404, message: 'Reference not found!', action: actionTag }

      await db.$transaction(async (tx) => {
        const txModel = getRefCommonModel(parsedInput.key, tx)

        //! lock before the read, a second restore must see the first one
        const nextSortOrder = await getNextRefSortOrder(parsedInput.key, tx)
        const current = await txModel.findUnique({ where: { code: parsedInput.code }, select: { deletedAt: true } })

        //* only a deleted entry goes last, a live one keeps its place
        const sortOrder = current?.deletedAt ? nextSortOrder : undefined

        await txModel.update({
          where: { code: parsedInput.code },
          data: { deletedAt: null, deletedBy: null, sortOrder, updatedBy: ctx.userCode }
        })
      })

      return { status: 200, message: 'Reference restored successfully!', action: actionTag }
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
