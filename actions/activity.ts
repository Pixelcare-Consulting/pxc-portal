'use server'

import { logger } from '@/lib/logger'
import db from '@/lib/db'
import { action, authenticationMiddleware, tenantMiddleware } from '@/lib/safe-action'
import { buildColumnFiltersWhere, buildGlobalFilterWhere, buildOrderBy, getDataTableParams } from '@/lib/data-table'
import { ActivityViewer, getActivityVisibilityWhere, splitOverdueFilter } from '@/lib/activity'
import { DataTableParams, dataTableParamsSchema } from '@/schema/data-table'
import { createAttachmentMoves, syncEditorAttachments } from '@/lib/file-attachment-server'
import { getRichTextPlainText, normalizeRichTextValue } from '@/lib/rich-text'
import { Prisma } from '@/prisma/generated/client'
import { PModels } from '@/types/prisma'
import { ActivitiesPageInput, activitiesPageSchema, activityCodeSchema, activityFormSchema } from '@/schema/activity'
import { cancelRecordSchema } from '@/schema/common'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { FILE_ATTACHMENT_MODULES } from '@/constants/file-attachment'
import { ACTIVITY_PAGE_SIZE, CALENDAR_EVENT_TYPE_CODES, CANCELLED_LOCKED_MESSAGE, REOPENED_EVENT_DATA } from '@/constants/activity'
import z from 'zod'

const ACTIVITY_USER_SELECT = { code: true, name: true, image: true, isActive: true, deletedAt: true } satisfies Prisma.UserSelect
const AUDIT_USER_SELECT = { code: true, name: true } satisfies Prisma.UserSelect

const COMMON_ACTIVITY_INCLUDE = {
  calendarEvent: {
    include: {
      type: true,
      lead: { select: { code: true, name: true } },
      participants: { include: { user: { select: ACTIVITY_USER_SELECT } }, orderBy: { user: { name: 'asc' } } },
      cancelledByUser: { select: AUDIT_USER_SELECT }
    }
  },
  opportunity: {
    select: {
      code: true,
      title: true,
      leadCode: true,
      cardCode: true,
      cardName: true,
      deletedAt: true,
      lead: { select: { code: true, name: true } }
    }
  },
  assignee: { select: ACTIVITY_USER_SELECT },
  priority: true,
  createdByUser: { select: AUDIT_USER_SELECT },
  updatedByUser: { select: AUDIT_USER_SELECT },
  deletedByUser: { select: AUDIT_USER_SELECT },
  completedByUser: { select: AUDIT_USER_SELECT }
} satisfies Prisma.ActivityInclude

export type ActivityWithInclude = Prisma.ActivityGetPayload<{ include: typeof COMMON_ACTIVITY_INCLUDE }>

const NOT_ALLOWED_MESSAGE = 'You are not allowed to do this!'
const CHANGED_MESSAGE = 'It changed meanwhile, refresh and try again!'

class StatusChangedError extends Error {}

export async function getActivitiesPage(dbCode: string, viewer: ActivityViewer, input: ActivitiesPageInput) {
  const { opportunityCode, cursor, globalFilter, columnFilters, isShowDeleted } = input

  const modelName: keyof PModels = 'Activity'

  //* scoped to one opportunity of the session's company
  const where: Prisma.ActivityWhereInput = { opportunityCode, dbCode, ...(isShowDeleted ? {} : { deletedAt: null }) }

  const filters: Prisma.ActivityWhereInput[] = [getActivityVisibilityWhere(viewer)]

  //* the body is searched through its plain text copy
  if (globalFilter) {
    filters.push(buildGlobalFilterWhere<typeof modelName>(globalFilter, { stringFields: ['title', 'description', 'bodyText'] }))
  }

  const { otherFilters, overdueWhere } = splitOverdueFilter(columnFilters ?? [])
  if (overdueWhere) filters.push(overdueWhere)

  if (otherFilters.length > 0) {
    filters.push(
      ...buildColumnFiltersWhere<typeof modelName>(otherFilters, {
        stringFields: ['type', 'status', 'priorityCode'],
        dateFields: [{ field: 'sortDate' }],
        relationFields: [{ id: 'eventTypeCode', relation: 'calendarEvent', field: 'typeCode' }]
      })
    )
  }

  where.AND = filters

  try {
    //* one extra row says whether another page exists
    //* newest first, id breaks ties so rows never repeat or skip
    const rows = await db.activity.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: ACTIVITY_PAGE_SIZE + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: COMMON_ACTIVITY_INCLUDE
    })

    const hasMore = rows.length > ACTIVITY_PAGE_SIZE
    const items = hasMore ? rows.slice(0, ACTIVITY_PAGE_SIZE) : rows

    return { items, nextCursor: hasMore ? items[items.length - 1].id : null }
  } catch (err: any) {
    logger.error(err, '[GET_ACTIVITIES_PAGE_ERROR]:')
    return { items: [], nextCursor: null }
  }
}

export const getActivitiesPageClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(activitiesPageSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { ability } = ctx
    if (!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.ACTIVITIES)) return { items: [], nextCursor: null }

    //* only a user who can restore sees deleted activities
    const canRestore = ability.can(PERMISSIONS_ALLOWED_ACTIONS.RESTORE, PERMISSIONS_CODES.ACTIVITIES)

    return getActivitiesPage(ctx.dbCode, ctx, { ...parsedInput, isShowDeleted: parsedInput.isShowDeleted && canRestore })
  })

export async function getDataTableActivitiesSvr(dbCode: string, viewer: ActivityViewer, params: DataTableParams) {
  const { perPage, offset, globalFilter, sorting, columnFilters, isExport, isShowDeleted } = getDataTableParams(params)

  const modelName: keyof PModels = 'Activity'

  //* every activity of the session's company, general ones included
  const where: Prisma.ActivityWhereInput = { dbCode, ...(isShowDeleted ? {} : { deletedAt: null }) }

  const filters: Prisma.ActivityWhereInput[] = [getActivityVisibilityWhere(viewer)]

  if (globalFilter) {
    filters.push(
      buildGlobalFilterWhere<typeof modelName>(globalFilter, {
        stringFields: ['title', 'description', 'bodyText'],
        numericFields: ['code'],
        relationFields: [
          { relation: 'opportunity', fields: ['title'], relationNullable: true },
          { relation: 'assignee', fields: ['name'], relationNullable: true }
        ]
      })
    )
  }

  const { otherFilters, overdueWhere } = splitOverdueFilter(columnFilters)
  if (overdueWhere) filters.push(overdueWhere)

  if (otherFilters.length > 0) {
    filters.push(
      ...buildColumnFiltersWhere<typeof modelName>(otherFilters, {
        stringFields: ['type', { field: 'status', nullable: true }],
        dateFields: [{ field: 'sortDate' }, { field: 'createdAt' }, { field: 'updatedAt' }],
        relationFields: [
          { id: 'priorityName', relation: 'priority', field: 'name', relationNullable: true },
          { id: 'eventTypeName', relation: 'calendarEvent', field: 'type.name' }
        ]
      })
    )
  }

  where.AND = filters

  //* newest first unless a sort arrives
  const sorted = buildOrderBy<typeof modelName>(sorting, {
    relationFields: [
      { id: 'opportunityTitle', relation: 'opportunity', field: 'title' },
      { id: 'priorityName', relation: 'priority', field: 'name' }
    ]
  }) as Prisma.ActivityOrderByWithRelationInput[]

  const orderBy = sorted.length > 0 ? sorted : [{ createdAt: 'desc' as const }, { id: 'desc' as const }]

  try {
    const [data, rowCount] = await db.$transaction([
      db.activity.findMany({ where, ...(isExport ? {} : { skip: offset, take: perPage }), orderBy, include: COMMON_ACTIVITY_INCLUDE }),
      db.activity.count({ where })
    ])

    return { data, rowCount }
  } catch (err: any) {
    logger.error(err, '[GET_DATA_TABLE_ACTIVITIES_ERROR]:')
    return { data: [] as ActivityWithInclude[], rowCount: 0 }
  }
}

export const getDataTableActivitiesSvrClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(dataTableParamsSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { ability } = ctx
    const canView = ability?.can(PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.ACTIVITIES)
    const canExport = ability?.can(PERMISSIONS_ALLOWED_ACTIONS.EXPORT, PERMISSIONS_CODES.ACTIVITIES)

    if (!canView || (parsedInput.isExport && !canExport)) return { data: [] as ActivityWithInclude[], rowCount: 0 }

    //* only a user who can restore sees deleted activities
    const canRestore = ability?.can(PERMISSIONS_ALLOWED_ACTIONS.RESTORE, PERMISSIONS_CODES.ACTIVITIES)

    return getDataTableActivitiesSvr(ctx.dbCode, ctx, { ...parsedInput, isShowDeleted: parsedInput.isShowDeleted && canRestore })
  })

export async function getActivityByCode(dbCode: string, viewer: ActivityViewer, code?: number | null) {
  if (!code) return null

  try {
    //* another company's or someone else's activity reads as missing
    return await db.activity.findFirst({
      where: { code, dbCode, ...getActivityVisibilityWhere(viewer) },
      include: COMMON_ACTIVITY_INCLUDE
    })
  } catch (err: any) {
    logger.error(err, '[GET_ACTIVITY_BY_CODE_ERROR]:')
    return null
  }
}

export const getActivityByCodeClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(z.object({ code: z.number().nullish() }))
  .action(async ({ ctx, parsedInput }) => {
    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.ACTIVITIES)) return null
    return getActivityByCode(ctx.dbCode, ctx, parsedInput.code)
  })

export const upsertActivityClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(activityFormSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { dbCode, userCode, ability } = ctx
    const { code, opportunityCode, type, title, description, body, isAllDay } = parsedInput
    const actionTag = 'UPSERT_ACTIVITY'
    const isCreate = !code

    const requiredAction = isCreate ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT

    if (!ability?.can(requiredAction, PERMISSIONS_CODES.ACTIVITIES)) {
      return { status: 403, error: true, message: NOT_ALLOWED_MESSAGE, action: actionTag }
    }

    const canAssign = ability.can(PERMISSIONS_ALLOWED_ACTIONS.ASSIGN, PERMISSIONS_CODES.ACTIVITIES)
    const moves = createAttachmentMoves()

    try {
      const existing = isCreate
        ? null
        : await db.activity.findFirst({
            where: { code, dbCode, deletedAt: null, ...getActivityVisibilityWhere(ctx) },
            include: { calendarEvent: { select: { isCancelled: true } } }
          })

      if (!isCreate && !existing) return { status: 404, error: true, message: 'Activity not found!', action: actionTag }
      if (existing?.calendarEvent.isCancelled) return { status: 409, error: true, message: CANCELLED_LOCKED_MESSAGE, action: actionTag }

      //! a linked activity keeps its opportunity, a general one can be linked later
      const linkedOpportunityCode = existing?.opportunityCode ?? opportunityCode ?? null

      if (existing?.opportunityCode && opportunityCode !== existing.opportunityCode) {
        const message = 'An activity cannot move to another opportunity'
        return { status: 400, error: true, message, action: actionTag, paths: [{ field: 'opportunityCode', message }] }
      }

      const opportunity = linkedOpportunityCode
        ? await db.opportunity.findFirst({ where: { code: linkedOpportunityCode, dbCode, deletedAt: null } })
        : null

      if (linkedOpportunityCode && !opportunity) {
        const message = 'Opportunity not found, pick another one'
        return { status: 404, error: true, message, action: actionTag, paths: [{ field: 'opportunityCode', message }] }
      }

      if (existing && existing.type !== type) {
        return { status: 400, error: true, message: 'An activity cannot change its type!', action: actionTag }
      }

      //* the event fields both types write
      let eventData: Omit<Prisma.CalendarEventUncheckedCreateInput, 'title' | 'description' | 'dbCode'>
      let taskData: Pick<Prisma.ActivityUncheckedCreateInput, 'assigneeCode' | 'priorityCode'> = { assigneeCode: null, priorityCode: null }
      let participantCodes: number[] = []

      if (parsedInput.type === 'TASK') {
        //! without assign the sender owns a new task, and an edit keeps the stored assignee
        let assigneeCode = isCreate ? userCode : (existing?.assigneeCode ?? userCode)

        if (canAssign) {
          const assignee = await db.user.findFirst({ where: { code: parsedInput.assigneeCode, isActive: true, deletedAt: null } })
          const isUnchanged = parsedInput.assigneeCode === existing?.assigneeCode

          if (!assignee && !isUnchanged) {
            const message = 'Assignee not found or inactive, pick another one'
            return { status: 400, error: true, message, action: actionTag, paths: [{ field: 'assigneeCode', message }] }
          }

          assigneeCode = parsedInput.assigneeCode
        }

        const priority = await db.refPriority.findFirst({ where: { code: parsedInput.priorityCode, deletedAt: null } })

        if (!priority) {
          const message = 'Priority not found, pick another one'
          return { status: 400, error: true, message, action: actionTag, paths: [{ field: 'priorityCode', message }] }
        }

        //! the form already normalized all day dates in the user's time zone
        eventData = {
          typeCode: CALENDAR_EVENT_TYPE_CODES.TASK,
          startDate: parsedInput.dueDate,
          endDate: parsedInput.dueDate,
          isAllDay,
          leadCode: null,
          link: null
        }

        taskData = { assigneeCode, priorityCode: parsedInput.priorityCode }
      } else {
        const { typeCode, startDate, endDate, leadCode, link } = parsedInput

        const eventType =
          typeCode === CALENDAR_EVENT_TYPE_CODES.TASK
            ? null
            : await db.refCalendarEventType.findFirst({ where: { code: typeCode, deletedAt: null, isActive: true } })

        if (!eventType) {
          const message = 'Event type not found, pick another one'
          return { status: 400, error: true, message, action: actionTag, paths: [{ field: 'typeCode', message }] }
        }

        //! only a general event stores a lead, an opportunity brings its own
        if (leadCode && !opportunity) {
          const lead = await db.lead.findFirst({ where: { code: leadCode, dbCode } })

          if (!lead) {
            const message = 'Lead not found, pick another one'
            return { status: 400, error: true, message, action: actionTag, paths: [{ field: 'leadCode', message }] }
          }
        }

        //* unknown user codes are dropped
        const users = await db.user.findMany({ where: { code: { in: parsedInput.participantCodes } }, select: { code: true } })
        participantCodes = users.map((user) => user.code)

        eventData = { typeCode, startDate, endDate, isAllDay, leadCode: opportunity ? null : (leadCode ?? null), link: link || null }
      }

      const normalizedBody = normalizeRichTextValue(body)

      const activity = await db.$transaction(async (tx) => {
        //* the event mirrors the activity's text
        const eventFields = { ...eventData, title, description: description || null, updatedBy: userCode }

        //! guarded, a cancel that lands after the check above rolls this save back
        if (existing) {
          const guarded = await tx.calendarEvent.updateMany({
            where: { code: existing.calendarEventCode, isCancelled: false },
            data: eventFields
          })

          if (guarded.count === 0) throw new StatusChangedError()
        }

        const calendarEvent = existing
          ? await tx.calendarEvent.findUniqueOrThrow({ where: { code: existing.calendarEventCode } })
          : await tx.calendarEvent.create({ data: { ...eventFields, dbCode, createdBy: userCode } })

        if (parsedInput.type === 'EVENT') {
          await tx.calendarEventParticipant.deleteMany({ where: { calendarEventCode: calendarEvent.code } })

          if (participantCodes.length > 0) {
            await tx.calendarEventParticipant.createMany({
              data: participantCodes.map((participantCode) => ({ calendarEventCode: calendarEvent.code, userCode: participantCode }))
            })
          }
        }

        const activityFields = {
          title,
          description: description || null,
          body: normalizedBody ? (normalizedBody as Prisma.InputJsonValue) : Prisma.DbNull,
          bodyText: getRichTextPlainText(normalizedBody) || null,
          sortDate: calendarEvent.startDate,
          opportunityCode: opportunity?.code ?? null,
          ...taskData,
          updatedBy: userCode
        }

        const saved = existing
          ? await tx.activity.update({ where: { code: existing.code }, data: activityFields, include: COMMON_ACTIVITY_INCLUDE })
          : await tx.activity.create({
              data: {
                ...activityFields,
                type,
                dbCode,
                calendarEventCode: calendarEvent.code,
                status: 'OPEN', //* events too, so a cancel shows in the status column
                createdBy: userCode
              },
              include: COMMON_ACTIVITY_INCLUDE
            })

        await syncEditorAttachments(tx, {
          uploadKey: FILE_ATTACHMENT_MODULES.ACTIVITIES,
          referenceId: String(saved.code),
          content: normalizedBody ?? [],
          ability,
          moves
        })

        return saved
      })

      await moves.finish()

      const label = type === 'TASK' ? 'Task' : 'Event'

      return { status: 200, error: false, message: `${label} saved successfully!`, action: actionTag, data: { activity } }
    } catch (err: any) {
      await moves.undo()

      if (err instanceof StatusChangedError) return { status: 409, error: true, message: CANCELLED_LOCKED_MESSAGE, action: actionTag }

      logger.error(err, `[${actionTag}_ERROR]:`)
      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })

export const completeActivityClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(activityCodeSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { dbCode, userCode, ability } = ctx
    const actionTag = 'COMPLETE_ACTIVITY'

    if (!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.COMPLETE, PERMISSIONS_CODES.ACTIVITIES)) {
      return { status: 403, error: true, message: NOT_ALLOWED_MESSAGE, action: actionTag }
    }

    try {
      const activity = await db.activity.findFirst({
        where: { code: parsedInput.code, dbCode, deletedAt: null, ...getActivityVisibilityWhere(ctx) }
      })

      if (!activity) return { status: 404, error: true, message: 'Activity not found!', action: actionTag }
      if (activity.type !== 'TASK') return { status: 400, error: true, message: 'Only a task can be done!', action: actionTag }

      //* the assignee or a user who can assign
      const isAssignee = activity.assigneeCode === userCode
      const canAssign = ability.can(PERMISSIONS_ALLOWED_ACTIONS.ASSIGN, PERMISSIONS_CODES.ACTIVITIES)

      if (!isAssignee && !canAssign) return { status: 403, error: true, message: NOT_ALLOWED_MESSAGE, action: actionTag }
      if (activity.status !== 'OPEN') return { status: 409, error: true, message: 'Only an open task can be done', action: actionTag }

      //* guarded on the status read, a cancel in another tab wins
      const done = await db.activity.updateMany({
        where: { code: activity.code, status: 'OPEN' },
        data: { status: 'DONE', completedAt: new Date(), completedBy: userCode, updatedBy: userCode }
      })

      if (done.count === 0) return { status: 409, error: true, message: CHANGED_MESSAGE, action: actionTag }

      return { status: 200, error: false, message: 'Task marked as done!', action: actionTag }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)
      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })

//* the action alone decides, the assignee rule is only for done
export const cancelActivityClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(cancelRecordSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { dbCode, userCode, ability } = ctx
    const { code, reason } = parsedInput
    const actionTag = 'CANCEL_ACTIVITY'

    if (!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.CANCEL, PERMISSIONS_CODES.ACTIVITIES)) {
      return { status: 403, error: true, message: NOT_ALLOWED_MESSAGE, action: actionTag }
    }

    try {
      const activity = await db.activity.findFirst({
        where: { code, dbCode, deletedAt: null, ...getActivityVisibilityWhere(ctx) },
        include: { calendarEvent: { select: { isCancelled: true } } }
      })

      if (!activity) return { status: 404, error: true, message: 'Activity not found!', action: actionTag }
      if (activity.calendarEvent.isCancelled) return { status: 409, error: true, message: 'Already cancelled', action: actionTag }

      const isTask = activity.type === 'TASK'

      if (isTask && activity.status !== 'OPEN') {
        return { status: 409, error: true, message: 'Only an open task can be cancelled', action: actionTag }
      }

      //* the event carries the reason, the task keeps its status
      //! both writes are guarded on the state read, so a racing tab rolls back
      await db.$transaction(async (tx) => {
        const event = await tx.calendarEvent.updateMany({
          where: { code: activity.calendarEventCode, isCancelled: false },
          data: { isCancelled: true, cancelReason: reason, cancelledAt: new Date(), cancelledBy: userCode, updatedBy: userCode }
        })

        //* an event's status follows too, only a task's is guarded since a done task can't be cancelled
        const saved = await tx.activity.updateMany({
          where: { code: activity.code, ...(isTask ? { status: 'OPEN' as const } : {}) },
          data: { status: 'CANCELLED', updatedBy: userCode }
        })

        if (event.count === 0 || saved.count === 0) throw new StatusChangedError()
      })

      return { status: 200, error: false, message: `${isTask ? 'Task' : 'Event'} cancelled successfully!`, action: actionTag }
    } catch (err: any) {
      if (err instanceof StatusChangedError) return { status: 409, error: true, message: CHANGED_MESSAGE, action: actionTag }

      logger.error(err, `[${actionTag}_ERROR]:`)
      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })

//* reopens a done or cancelled task, or a cancelled event
export const reopenActivityClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(activityCodeSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { dbCode, userCode, ability } = ctx
    const actionTag = 'REOPEN_ACTIVITY'

    if (!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.REOPEN, PERMISSIONS_CODES.ACTIVITIES)) {
      return { status: 403, error: true, message: NOT_ALLOWED_MESSAGE, action: actionTag }
    }

    try {
      const activity = await db.activity.findFirst({
        where: { code: parsedInput.code, dbCode, deletedAt: null, ...getActivityVisibilityWhere(ctx) },
        include: { calendarEvent: { select: { isCancelled: true } } }
      })

      if (!activity) return { status: 404, error: true, message: 'Activity not found!', action: actionTag }

      const isTask = activity.type === 'TASK'
      const isClosed = isTask ? activity.status !== 'OPEN' : activity.calendarEvent.isCancelled

      if (!isClosed) return { status: 409, error: true, message: 'Already open', action: actionTag }

      //! guarded on the state read, a task on its status and an event on its flag
      await db.$transaction(async (tx) => {
        const event = await tx.calendarEvent.updateMany({
          where: { code: activity.calendarEventCode, ...(isTask ? {} : { isCancelled: true }) },
          data: { ...REOPENED_EVENT_DATA, updatedBy: userCode }
        })

        const saved = await tx.activity.updateMany({
          where: { code: activity.code, ...(isTask ? { status: { not: 'OPEN' as const } } : {}) },
          data: { status: 'OPEN', completedAt: null, completedBy: null, updatedBy: userCode }
        })

        if (event.count === 0 || saved.count === 0) throw new StatusChangedError()
      })

      return { status: 200, error: false, message: `${isTask ? 'Task' : 'Event'} reopened successfully!`, action: actionTag }
    } catch (err: any) {
      if (err instanceof StatusChangedError) return { status: 409, error: true, message: CHANGED_MESSAGE, action: actionTag }

      logger.error(err, `[${actionTag}_ERROR]:`)
      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })

export const deleteActivityClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(activityCodeSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { dbCode, userCode, ability } = ctx
    const actionTag = 'DELETE_ACTIVITY'

    if (!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.DELETE, PERMISSIONS_CODES.ACTIVITIES)) {
      return { status: 403, error: true, message: NOT_ALLOWED_MESSAGE, action: actionTag }
    }

    try {
      const activity = await db.activity.findFirst({
        where: { code: parsedInput.code, dbCode, deletedAt: null, ...getActivityVisibilityWhere(ctx) }
      })

      if (!activity) return { status: 404, error: true, message: 'Activity not found!', action: actionTag }

      const deleted = { deletedAt: new Date(), deletedBy: userCode }

      //* the event follows its activity
      await db.$transaction([
        db.activity.update({ where: { code: activity.code }, data: deleted }),
        db.calendarEvent.update({ where: { code: activity.calendarEventCode }, data: deleted })
      ])

      return { status: 200, error: false, message: 'Activity deleted successfully!', action: actionTag }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)
      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })

export const restoreActivityClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(activityCodeSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { dbCode, userCode, ability } = ctx
    const actionTag = 'RESTORE_ACTIVITY'

    if (!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.RESTORE, PERMISSIONS_CODES.ACTIVITIES)) {
      return { status: 403, error: true, message: NOT_ALLOWED_MESSAGE, action: actionTag }
    }

    try {
      const activity = await db.activity.findFirst({
        where: { code: parsedInput.code, dbCode, deletedAt: { not: null }, ...getActivityVisibilityWhere(ctx) }
      })

      if (!activity) return { status: 404, error: true, message: 'Activity not found!', action: actionTag }

      const restored = { deletedAt: null, deletedBy: null, updatedBy: userCode }

      await db.$transaction([
        db.activity.update({ where: { code: activity.code }, data: restored }),
        db.calendarEvent.update({ where: { code: activity.calendarEventCode }, data: restored })
      ])

      return { status: 200, error: false, message: 'Activity restored successfully!', action: actionTag }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)
      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })
