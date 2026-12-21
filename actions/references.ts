'use server'

import z from 'zod'
import { action, authenticationMiddleware } from '@/lib/safe-action'

import { logger } from '@/lib/logger'
import { getRefCommonModel, REF_UNCOMMON_COUNTERS } from '@/lib/references-model'
import { refCommonFormSchema, refParamsSchema } from '@/schema/references'
import { RefCommonKey, RefCommonOrderByWithRelationInput, RefCommonWhereInput, RefUncommonKey } from '@/types/references'
import { DataTableParams, dataTableParamsSchema } from '@/schema/data-table'
import { buildColumnFiltersWhere, buildGlobalFilterWhere, getDataTableParams } from '@/lib/data-table'
import { PModels } from '@/types/prisma'
import { REF_COMMON_MAPPING, REF_COMMON_MODULE, REF_DEFAULT_COMMON_MODEL, REF_UNCOMMON_MAPPING } from '@/constants/references'
import db from '@/lib/db'
import { FilterOption } from '@/types/data-table'
import { PERMISSIONS_CODES } from '@/constants/permission'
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
    const { userCode } = ctx
    const actionTag = 'UPSERT_REF_COMMON'
    const isCreate = !originalCode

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
    try {
      const model = getRefCommonModel(parsedInput.key)

      const refCommon = await model.findUnique({ where: { code: parsedInput.code } })

      if (!refCommon) return { error: true, status: 404, message: 'Reference not found!', action: actionTag }

      if (refCommon.isSystem) return { error: true, status: 403, message: 'System references cannot be deleted!', action: actionTag }

      await model.update({ where: { code: parsedInput.code }, data: { deletedAt: new Date(), deletedBy: ctx.userCode } })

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
    try {
      const model = getRefCommonModel(parsedInput.key)

      const refCommon = await model.findUnique({ where: { code: parsedInput.code } })

      if (!refCommon) return { error: true, status: 404, message: 'Reference not found!', action: actionTag }

      await model.update({ where: { code: parsedInput.code }, data: { deletedAt: null, deletedBy: null, updatedBy: ctx.userCode } })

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
