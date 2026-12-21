'use server'

import z from 'zod'

import { logger } from '@/lib/logger'
import db from '@/lib/db'
import { action, authenticationMiddleware, tenantMiddleware } from '@/lib/safe-action'
import { buildColumnFiltersWhere, buildGlobalFilterWhere } from '@/lib/data-table'
import { getCalendarEventVisibilityWhere } from '@/lib/calendar-event'
import { ActivityViewer } from '@/lib/activity'
import { PModels } from '@/types/prisma'
import { Prisma } from '@/prisma/generated/client'
import { calendarEventParamsSchema, CalendarEventParams } from '@/schema/full-calendar-params'
import { calendarEventCodeSchema, calendarEventFormSchema } from '@/schema/calendar-event'
import { cancelRecordSchema } from '@/schema/common'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { CALENDAR_EVENT_TYPE_CODES, CANCELLED_LOCKED_MESSAGE, REOPENED_EVENT_DATA } from '@/constants/activity'

const CALENDAR_EVENT_USER_SELECT = { code: true, name: true, image: true, isActive: true, deletedAt: true } satisfies Prisma.UserSelect

const COMMON_CALENDAR_EVENT_INCLUDE = {
  type: { select: { code: true, name: true, color: true, isActive: true, deletedAt: true } },
  lead: { select: { code: true, name: true } },
  participants: { include: { user: { select: CALENDAR_EVENT_USER_SELECT } }, orderBy: { user: { name: 'asc' } } },
  cancelledByUser: { select: { code: true, name: true } },
  activity: {
    select: {
      code: true,
      type: true,
      status: true,
      title: true,
      deletedAt: true,
      assignee: { select: { code: true, name: true } },
      priority: { select: { code: true, name: true, color: true } },
      opportunity: { select: { code: true, title: true } }
    }
  }
} satisfies Prisma.CalendarEventInclude

export type CalendarEventWithInclude = Prisma.CalendarEventGetPayload<{ include: typeof COMMON_CALENDAR_EVENT_INCLUDE }>

const NOT_ALLOWED_MESSAGE = 'You are not allowed to do this!'
const CHANGED_MESSAGE = 'It changed meanwhile, refresh and try again!'

class StatusChangedError extends Error {}

const getLockedMessage = (title: string) => `Managed by activity "${title}", edit it from Activities.`

export async function getCalendarEventsSvr(dbCode: string, viewer: ActivityViewer, params: CalendarEventParams) {
  const { start, end, globalFilter, columnFilters = [], isShowDeleted, isShowCancelled } = params

  const modelName: keyof PModels = 'CalendarEvent'

  //* overlap, an event starting before the window but running into it still belongs
  const where: Prisma.CalendarEventWhereInput = {
    dbCode,
    ...(isShowDeleted ? {} : { deletedAt: null }),
    startDate: { lte: end },
    endDate: { gte: start }
  }

  //! visibility sits in AND, the global filter brings its own OR
  const filters: Prisma.CalendarEventWhereInput[] = [getCalendarEventVisibilityWhere(viewer)]

  //* cancelled events show unless the toggle hides them
  if (isShowCancelled === false) filters.push({ isCancelled: false })

  if (globalFilter) {
    filters.push(
      buildGlobalFilterWhere<typeof modelName>(globalFilter, {
        stringFields: ['title', 'description'],
        relationFields: [
          { relation: 'type', fields: ['name'] },
          { relation: 'lead', fields: ['name'], relationNullable: true }
        ]
      })
    )
  }

  if (columnFilters.length > 0) {
    filters.push(
      ...buildColumnFiltersWhere<typeof modelName>(columnFilters, {
        booleanFields: [{ field: 'isAllDay' }],
        dateFields: [{ field: 'startDate' }, { field: 'endDate' }],
        relationFields: [{ id: 'typeName', relation: 'type', field: 'name' }]
      })
    )
  }

  where.AND = filters

  try {
    return await db.calendarEvent.findMany({ where, include: COMMON_CALENDAR_EVENT_INCLUDE, orderBy: { startDate: 'asc' } })
  } catch (err: any) {
    logger.error(err, '[GET_CALENDAR_EVENTS_ERROR]:')
    return []
  }
}

export const getCalendarEventsSvrClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(calendarEventParamsSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { ability } = ctx
    if (!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.CALENDAR)) return [] as CalendarEventWithInclude[]

    //* only a user who can restore sees deleted events
    const canRestore = ability.can(PERMISSIONS_ALLOWED_ACTIONS.RESTORE, PERMISSIONS_CODES.CALENDAR)

    return getCalendarEventsSvr(ctx.dbCode, ctx, { ...parsedInput, isShowDeleted: !!parsedInput.isShowDeleted && canRestore })
  })

export async function getCalendarEventByCode(dbCode: string, viewer: ActivityViewer, code?: number | null) {
  if (!code) return null

  try {
    //* another company's or someone else's event reads as missing
    return await db.calendarEvent.findFirst({
      where: { code, dbCode, AND: [getCalendarEventVisibilityWhere(viewer)] },
      include: COMMON_CALENDAR_EVENT_INCLUDE
    })
  } catch (err: any) {
    logger.error(err, '[GET_CALENDAR_EVENT_BY_CODE_ERROR]:')
    return null
  }
}

export const getCalendarEventByCodeClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(z.object({ code: z.number().nullish() }))
  .action(async ({ ctx, parsedInput }) => {
    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.CALENDAR)) return null
    return getCalendarEventByCode(ctx.dbCode, ctx, parsedInput.code)
  })

//! calendarEventFormSchema carries a refine, so only `.and` can extend it
export const upsertCalendarEventClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(calendarEventFormSchema.and(z.object({ code: z.number().nullish() })))
  .action(async ({ ctx, parsedInput }) => {
    const { dbCode, userCode, ability } = ctx
    const { code, typeCode, title, description, startDate, endDate, isAllDay, leadCode, link, notes } = parsedInput
    const actionTag = 'UPSERT_CALENDAR_EVENT'
    const isCreate = !code

    const requiredAction = isCreate ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT

    if (!ability?.can(requiredAction, PERMISSIONS_CODES.CALENDAR)) {
      return { status: 403, error: true, message: NOT_ALLOWED_MESSAGE, action: actionTag }
    }

    //! tasks come only from activities
    if (typeCode === CALENDAR_EVENT_TYPE_CODES.TASK) {
      const message = 'Tasks come from Activities, pick another type'
      return { status: 400, error: true, message, action: actionTag, paths: [{ field: 'typeCode', message }] }
    }

    try {
      const existing = isCreate
        ? null
        : await db.calendarEvent.findFirst({
            where: { code, dbCode, deletedAt: null, AND: [getCalendarEventVisibilityWhere(ctx)] },
            include: { activity: { select: { title: true } } }
          })

      if (!isCreate && !existing) return { status: 404, error: true, message: 'Event not found!', action: actionTag }

      //! an activity's event changes only through its activity
      if (existing?.activity) return { status: 403, error: true, message: getLockedMessage(existing.activity.title), action: actionTag }

      //* covers move and resize too, both save through here
      if (existing?.isCancelled) return { status: 409, error: true, message: CANCELLED_LOCKED_MESSAGE, action: actionTag }

      //* an unchanged type stays valid even when it was deactivated since
      const isTypeUnchanged = existing?.typeCode === typeCode
      const type = await db.refCalendarEventType.findFirst({
        where: { code: typeCode, deletedAt: null, ...(isTypeUnchanged ? {} : { isActive: true }) }
      })

      if (!type) {
        const message = 'Event type not found, pick another one'
        return { status: 400, error: true, message, action: actionTag, paths: [{ field: 'typeCode', message }] }
      }

      if (leadCode) {
        const lead = await db.lead.findFirst({ where: { code: leadCode, dbCode } })

        if (!lead) {
          const message = 'Lead not found, pick another one'
          return { status: 400, error: true, message, action: actionTag, paths: [{ field: 'leadCode', message }] }
        }
      }

      //* unknown user codes are dropped
      const users = await db.user.findMany({ where: { code: { in: parsedInput.participantCodes } }, select: { code: true } })
      const participantCodes = users.map((user) => user.code)

      //! the browser already normalized all day dates in the user's time zone
      const data = {
        typeCode,
        title,
        description: description || null,
        startDate,
        endDate,
        isAllDay,
        leadCode: leadCode ?? null,
        link: link || null,
        notes: notes || null,
        updatedBy: userCode
      }

      const calendarEvent = await db.$transaction(async (tx) => {
        //! guarded, a cancel that lands after the check above rolls this save back
        if (existing) {
          const guarded = await tx.calendarEvent.updateMany({ where: { code: existing.code, isCancelled: false }, data })
          if (guarded.count === 0) throw new StatusChangedError()
        }

        const saved = existing
          ? await tx.calendarEvent.findUniqueOrThrow({ where: { code: existing.code } })
          : await tx.calendarEvent.create({ data: { ...data, dbCode, createdBy: userCode } })

        await tx.calendarEventParticipant.deleteMany({ where: { calendarEventCode: saved.code } })

        if (participantCodes.length > 0) {
          await tx.calendarEventParticipant.createMany({
            data: participantCodes.map((participantCode) => ({ calendarEventCode: saved.code, userCode: participantCode }))
          })
        }

        return tx.calendarEvent.findUniqueOrThrow({ where: { code: saved.code }, include: COMMON_CALENDAR_EVENT_INCLUDE })
      })

      return {
        status: 200,
        error: false,
        message: isCreate ? 'Event added successfully!' : 'Event saved successfully!',
        action: actionTag,
        data: { calendarEvent }
      }
    } catch (err: any) {
      if (err instanceof StatusChangedError) return { status: 409, error: true, message: CANCELLED_LOCKED_MESSAGE, action: actionTag }

      logger.error(err, `[${actionTag}_ERROR]:`)
      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })

export const deleteCalendarEventClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(calendarEventCodeSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { dbCode, userCode, ability } = ctx
    const actionTag = 'DELETE_CALENDAR_EVENT'

    if (!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.DELETE, PERMISSIONS_CODES.CALENDAR)) {
      return { status: 403, error: true, message: NOT_ALLOWED_MESSAGE, action: actionTag }
    }

    try {
      const calendarEvent = await db.calendarEvent.findFirst({
        where: { code: parsedInput.code, dbCode, deletedAt: null, AND: [getCalendarEventVisibilityWhere(ctx)] },
        include: { activity: { select: { title: true } } }
      })

      if (!calendarEvent) return { status: 404, error: true, message: 'Event not found!', action: actionTag }

      //! an activity's event changes only through its activity
      if (calendarEvent.activity) {
        return { status: 403, error: true, message: getLockedMessage(calendarEvent.activity.title), action: actionTag }
      }

      await db.calendarEvent.update({ where: { code: calendarEvent.code }, data: { deletedAt: new Date(), deletedBy: userCode } })

      return { status: 200, error: false, message: 'Event deleted successfully!', action: actionTag }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)
      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })

export const cancelCalendarEventClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(cancelRecordSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { dbCode, userCode, ability } = ctx
    const actionTag = 'CANCEL_CALENDAR_EVENT'

    if (!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.CANCEL, PERMISSIONS_CODES.CALENDAR)) {
      return { status: 403, error: true, message: NOT_ALLOWED_MESSAGE, action: actionTag }
    }

    try {
      const calendarEvent = await db.calendarEvent.findFirst({
        where: { code: parsedInput.code, dbCode, deletedAt: null, AND: [getCalendarEventVisibilityWhere(ctx)] },
        include: { activity: { select: { title: true } } }
      })

      if (!calendarEvent) return { status: 404, error: true, message: 'Event not found!', action: actionTag }

      //! an activity's event is cancelled from activities
      if (calendarEvent.activity) {
        return { status: 403, error: true, message: getLockedMessage(calendarEvent.activity.title), action: actionTag }
      }

      if (calendarEvent.isCancelled) return { status: 409, error: true, message: 'Already cancelled', action: actionTag }

      //* guarded on the flag read, a racing tab gets 409
      const cancelled = await db.calendarEvent.updateMany({
        where: { code: calendarEvent.code, isCancelled: false },
        data: { isCancelled: true, cancelReason: parsedInput.reason, cancelledAt: new Date(), cancelledBy: userCode, updatedBy: userCode }
      })

      if (cancelled.count === 0) return { status: 409, error: true, message: CHANGED_MESSAGE, action: actionTag }

      return { status: 200, error: false, message: 'Event cancelled successfully!', action: actionTag }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)
      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })

export const reopenCalendarEventClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(calendarEventCodeSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { dbCode, userCode, ability } = ctx
    const actionTag = 'REOPEN_CALENDAR_EVENT'

    if (!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.REOPEN, PERMISSIONS_CODES.CALENDAR)) {
      return { status: 403, error: true, message: NOT_ALLOWED_MESSAGE, action: actionTag }
    }

    try {
      const calendarEvent = await db.calendarEvent.findFirst({
        where: { code: parsedInput.code, dbCode, deletedAt: null, AND: [getCalendarEventVisibilityWhere(ctx)] },
        include: { activity: { select: { title: true } } }
      })

      if (!calendarEvent) return { status: 404, error: true, message: 'Event not found!', action: actionTag }

      //! an activity's event is reopened only from activities
      if (calendarEvent.activity) {
        return { status: 403, error: true, message: getLockedMessage(calendarEvent.activity.title), action: actionTag }
      }

      if (!calendarEvent.isCancelled) return { status: 409, error: true, message: 'Already open', action: actionTag }

      const reopened = await db.calendarEvent.updateMany({
        where: { code: calendarEvent.code, isCancelled: true },
        data: { ...REOPENED_EVENT_DATA, updatedBy: userCode }
      })

      if (reopened.count === 0) return { status: 409, error: true, message: CHANGED_MESSAGE, action: actionTag }

      return { status: 200, error: false, message: 'Event reopened successfully!', action: actionTag }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)
      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })

export const restoreCalendarEventClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(calendarEventCodeSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { dbCode, userCode, ability } = ctx
    const actionTag = 'RESTORE_CALENDAR_EVENT'

    if (!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.RESTORE, PERMISSIONS_CODES.CALENDAR)) {
      return { status: 403, error: true, message: NOT_ALLOWED_MESSAGE, action: actionTag }
    }

    try {
      const calendarEvent = await db.calendarEvent.findFirst({
        where: { code: parsedInput.code, dbCode, deletedAt: { not: null }, AND: [getCalendarEventVisibilityWhere(ctx)] },
        include: { activity: { select: { title: true } } }
      })

      if (!calendarEvent) return { status: 404, error: true, message: 'Event not found!', action: actionTag }

      //! an activity's event changes only through its activity
      if (calendarEvent.activity) {
        return { status: 403, error: true, message: getLockedMessage(calendarEvent.activity.title), action: actionTag }
      }

      await db.calendarEvent.update({
        where: { code: calendarEvent.code },
        data: { deletedAt: null, deletedBy: null, updatedBy: userCode }
      })

      return { status: 200, error: false, message: 'Event restored successfully!', action: actionTag }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)
      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })
