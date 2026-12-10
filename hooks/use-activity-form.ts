import { useMemo } from 'react'
import { addDays, addHours, setHours, startOfHour } from 'date-fns'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { Value } from 'platejs'

import CanView from '@/components/rbac/can-view'
import { getRefDefaultValue, toFormOption, toFormOptions, withCurrentOption } from '@/lib/form'
import { normalizeAllDayRange } from '@/lib/calendar-event'
import { useUsers } from '@/hooks/safe-actions/user'
import { useRefCommons } from '@/hooks/safe-actions/references'
import { CALENDAR_EVENT_TYPE_CODES } from '@/constants/activity'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import type { ActivityWithInclude } from '@/actions/activity'
import { type ActivityForm, type ActivityFormInput, activityFormSchema } from '@/schema/activity'
import type { ActivityType } from '@/prisma/generated/client'

//* a new task is due tomorrow at 5 pm, so it never starts overdue
const DEFAULT_DUE_HOUR = 17

export type ActivityFormOpportunity = { code: number; title: string }

type UseActivityFormProps = {
  type: ActivityType
  activity: ActivityWithInclude | null
  //* null on the activities page, the form picks one
  opportunity: ActivityFormOpportunity | null
  currentUserCode: number | null
}

export function useActivityForm({ type, activity, opportunity, currentUserCode }: UseActivityFormProps) {
  const isCreate = !activity
  const isTask = type === 'TASK'
  const isOpportunityPicker = !opportunity

  const isSuperUser = !!CanView({ subject: 'all', action: 'manage', isReturnBoolean: true })

  const priorities = useRefCommons('RefPriority')
  const eventTypes = useRefCommons('RefCalendarEventType')

  const values = useMemo<ActivityFormInput>(() => {
    const base = {
      code: activity?.code ?? null,
      opportunityCode: activity?.opportunityCode ?? opportunity?.code ?? '',
      opportunityTitle: activity?.opportunity?.title ?? opportunity?.title ?? '',
      title: activity?.title ?? '',
      description: activity?.description ?? '',
      body: (activity?.body as unknown as Value | null) ?? null,
      isAllDay: activity?.calendarEvent.isAllDay ?? false
    }

    if (isTask) {
      return {
        ...base,
        type: 'TASK',
        dueDate: activity?.calendarEvent.startDate ?? startOfHour(setHours(addDays(new Date(), 1), DEFAULT_DUE_HOUR)),
        priorityCode: activity?.priorityCode ?? getRefDefaultValue(priorities.data, 'code') ?? '',
        //* the super user picks an assignee, everyone else starts assigned to themselves
        assigneeCode: activity?.assigneeCode ?? (isSuperUser ? '' : (currentUserCode ?? ''))
      }
    }

    //* the next whole hour, for an hour
    const start = addHours(startOfHour(new Date()), 1)
    //* only a general event stores a lead
    const lead = activity?.calendarEvent.lead ?? null
    const defaultEventType = eventTypes.data.find((eventType) => eventType.isDefault && eventType.code !== CALENDAR_EVENT_TYPE_CODES.TASK)

    return {
      ...base,
      type: 'EVENT',
      typeCode: activity?.calendarEvent.typeCode ?? defaultEventType?.code ?? '',
      startDate: activity?.calendarEvent.startDate ?? start,
      endDate: activity?.calendarEvent.endDate ?? addHours(start, 1),
      //* the multiple picker matches strings, the schema turns them back into numbers
      participantCodes: activity?.calendarEvent.participants.map((participant) => String(participant.userCode)) ?? [],
      leadCode: lead?.code ?? null,
      leadName: lead?.name ?? '',
      link: activity?.calendarEvent.link ?? ''
    }
  }, [activity, opportunity, isTask, priorities.data, eventTypes.data, currentUserCode, isSuperUser])

  const form = useForm({
    mode: 'onChange',
    values,
    resolver: zodResolver(activityFormSchema)
  })

  const users = useUsers()

  const canAssign = !!CanView({ subject: PERMISSIONS_CODES.ACTIVITIES, action: PERMISSIONS_ALLOWED_ACTIONS.ASSIGN, isReturnBoolean: true })

  const priorityOptions = useMemo(
    () => withCurrentOption(toFormOptions(priorities.data), activity?.priority ? toFormOption(activity.priority) : null),
    [priorities.data, activity]
  )

  //* the system task type is never picked by hand
  const eventTypeOptions = useMemo(
    () =>
      withCurrentOption(
        toFormOptions(eventTypes.data.filter((eventType) => eventType.code !== CALENDAR_EVENT_TYPE_CODES.TASK)),
        activity && !isTask ? toFormOption(activity.calendarEvent.type) : null
      ),
    [eventTypes.data, activity, isTask]
  )

  //* active users only, a saved assignee or participant stays selectable
  const userOptions = useMemo(() => {
    const activeOptions = users.data
      .filter((user) => user.isActive)
      .map(({ code, name, image, isActive, deletedAt }) => toFormOption({ code, name, image, isActive, deletedAt }))

    const savedUsers = isTask
      ? activity?.assignee
        ? [activity.assignee]
        : []
      : (activity?.calendarEvent.participants.map((participant) => participant.user) ?? [])

    return savedUsers.reduce((options, user) => withCurrentOption(options, toFormOption(user)), activeOptions)
  }, [users.data, activity, isTask])

  return {
    form,
    values,
    isCreate,
    isTask,
    isOpportunityPicker,
    canAssign,
    options: { priorityOptions, eventTypeOptions, userOptions },
    loading: {
      priorities: priorities.isLoading,
      eventTypes: eventTypes.isLoading,
      users: users.isLoading
    }
  }
}

export type ActivityFormSetup = ReturnType<typeof useActivityForm>

//! normalized in the browser, in the user's time zone, the server keeps the dates as sent
export function toActivityPayload(values: ActivityForm): ActivityForm {
  if (values.type === 'TASK') {
    return { ...values, dueDate: normalizeAllDayRange(values.dueDate, values.dueDate, values.isAllDay).startDate }
  }

  return { ...values, ...normalizeAllDayRange(values.startDate, values.endDate, values.isAllDay) }
}
