'use client'

import { useMemo, useState } from 'react'
import { addMinutes, set } from 'date-fns'
import { toast } from 'sonner'
import { useAction } from 'next-safe-action/hooks'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import { Icons } from '@/components/icons'
import { Button } from '@/components/ui/button'
import Modal from '@/components/modal'
import { FieldGroup } from '@/components/ui/field'
import { Row } from '@/components/row'
import { Column } from '@/components/column'
import { ScrollArea } from '@/components/ui/scroll-area'
import { InputGroupButton } from '@/components/ui/input-group'
import { ComboboxField } from '@/components/forms/combobox-field'
import DatePickerField from '@/components/forms/date-picker-field'
import InputField from '@/components/forms/input-field'
import SwitchField from '@/components/forms/switch-field'
import TextareaField from '@/components/forms/textarea-field'
import LoadingButton from '@/components/forms/button-field'
import { LeadPickerModal } from '@/app/(protected)/sales-quotations/_components/picker-modals'
import { logger } from '@/lib/logger'
import { normalizeAllDayRange } from '@/lib/calendar-event'
import { getRefDefaultValue, toFormOption, toFormOptions, withCurrentOption } from '@/lib/form'
import { useUsers } from '@/hooks/safe-actions/user'
import { useRefCommons } from '@/hooks/safe-actions/references'
import { useSubmitIntent } from '@/hooks/use-submit-intent'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { CalendarEventWithInclude, upsertCalendarEventClient } from '@/actions/calendar-event'
import type { LeadWithInclude } from '@/actions/lead'
import { CalendarEventForm as CalendarEventFormValues, CalendarEventFormInput, calendarEventFormSchema } from '@/schema/calendar-event'
import { CALENDAR_EVENT_TYPE_CODES } from '@/constants/activity'

const FORM_ID = 'calendar-event-form'

//* where the click landed, an empty slot seeds the start and the half hour it was dropped on
export type CalendarEventFormHint = { startDate: Date; startTime?: { hour: number; minute: number } }

type CalendarEventFormProps = {
  isOpen: boolean
  hint: CalendarEventFormHint | null
  calendarEvent: CalendarEventWithInclude | null
  onClose: () => void
  onSuccess: () => void
  onSaveAndNew: () => void
}

export default function CalendarEventForm({ isOpen, hint, calendarEvent, onClose, onSuccess, onSaveAndNew }: CalendarEventFormProps) {
  const isCreate = !calendarEvent

  const types = useRefCommons('RefCalendarEventType')
  const users = useUsers()

  //! tasks come only from activities, so the picker never offers that type
  const eventTypes = useMemo(() => types.data.filter((type) => type.code !== CALENDAR_EVENT_TYPE_CODES.TASK), [types.data])
  const defaultTypeCode = getRefDefaultValue(eventTypes, 'code')

  const defaultValues = useMemo<CalendarEventFormInput>(() => {
    //* the clicked slot decides the start, otherwise it is now
    const base = hint?.startDate ?? new Date()
    const start = hint?.startTime ? set(base, { hours: hint.startTime.hour, minutes: hint.startTime.minute, seconds: 0, milliseconds: 0 }) : base // prettier-ignore

    return {
      typeCode: defaultTypeCode ?? '',
      title: '',
      description: '',
      startDate: start,
      endDate: addMinutes(start, 30),
      isAllDay: false,
      participantCodes: [],
      leadCode: null,
      leadName: '',
      link: '',
      notes: ''
    }
  }, [hint, defaultTypeCode])

  const values = useMemo<CalendarEventFormInput>(() => {
    if (!calendarEvent) return defaultValues

    return {
      typeCode: calendarEvent.typeCode,
      title: calendarEvent.title,
      description: calendarEvent.description ?? '',
      startDate: calendarEvent.startDate,
      endDate: calendarEvent.endDate,
      isAllDay: calendarEvent.isAllDay,
      //* the multiple picker matches strings, the schema turns them back into numbers
      participantCodes: calendarEvent.participants.map((participant) => String(participant.userCode)),
      leadCode: calendarEvent.lead?.code ?? null,
      leadName: calendarEvent.lead?.name ?? '',
      link: calendarEvent.link ?? '',
      notes: calendarEvent.notes ?? ''
    }
  }, [calendarEvent, defaultValues])

  const form = useForm({
    mode: 'onChange',
    values,
    resetOptions: { keepDirtyValues: true },
    resolver: zodResolver(calendarEventFormSchema)
  })

  const [isAllDay, leadCode] = useWatch({ control: form.control, name: ['isAllDay', 'leadCode'] })

  const upsertCalendarEventAction = useAction(upsertCalendarEventClient)

  const { intent, setIntent, consumeIntent } = useSubmitIntent()

  const [isLeadPickerOpen, setIsLeadPickerOpen] = useState(false)

  const typesOptions = useMemo(
    () =>
      withCurrentOption(
        toFormOptions(eventTypes.filter((type) => type.isActive)),
        calendarEvent?.type ? toFormOption(calendarEvent.type) : null
      ),
    [eventTypes, calendarEvent]
  )

  //* active users only, a saved participant stays selectable
  const userOptions = useMemo(() => {
    const activeOptions = users.data
      .filter((user) => user.isActive)
      .map(({ code, name, image, isActive, deletedAt }) => toFormOption({ code, name, image, isActive, deletedAt }))

    const savedUsers = calendarEvent?.participants.map((participant) => participant.user) ?? []

    return savedUsers.reduce((options, user) => withCurrentOption(options, toFormOption(user)), activeOptions)
  }, [users.data, calendarEvent])

  const setLead = (lead: { code: number; name: string } | null) => {
    form.setValue('leadCode', lead?.code ?? null, { shouldDirty: true })
    form.setValue('leadName', lead?.name ?? '')
  }

  const handleSelectLead = (lead: LeadWithInclude) => {
    setLead(lead)
    setIsLeadPickerOpen(false)
  }

  //! the modal stays mounted, so cancelling has to clear the form, keepDirtyValues would bring the edits back
  const handleClose = () => {
    onClose()
    form.reset(values, { keepDirtyValues: false })
  }

  const guardSubmit = useSubmitGuard()

  const handleSubmit = guardSubmit(async (formValues: CalendarEventFormValues) => {
    const submitIntent = consumeIntent()

    try {
      //! normalized here, startOfDay on the server uses the server's time zone and moves the day
      const range = normalizeAllDayRange(formValues.startDate, formValues.endDate, formValues.isAllDay)

      const response = await upsertCalendarEventAction.executeAsync({ code: calendarEvent?.code ?? null, ...formValues, ...range })

      const result = response?.data

      if (result?.paths) result.paths.forEach(({ field, message }) => form.setError(field as keyof CalendarEventFormValues, { message }))

      if (result?.error) {
        toast.error(result.message)
        return
      }

      toast.success(result?.message)

      onSuccess()

      //* save and new keeps the modal open on a blank form, editing flips the parent back to create
      if (submitIntent === 'save-new') {
        if (!isCreate) onSaveAndNew()
        //! the modal stays mounted, so clear it here, the values sync would keep the edited fields
        form.reset(defaultValues, { keepDirtyValues: false })
        return
      }

      handleClose()
    } catch (err: any) {
      logger.error(err, '[CALENDAR_EVENT_FORM_HANDLE_SUBMIT_ERROR]:')
      toast.error('Something went wrong! Please try again later.')
    }
  })

  return (
    <Modal
      isOpen={isOpen}
      size='xl'
      isModal={false}
      isCloseOnEscape={false}
      isCloseOnOutsideClick={false}
      title={isCreate ? 'Add Event' : 'Edit Event'}
      description={isCreate ? 'Schedule a new event on the calendar' : 'Update this event'}
      onClose={handleClose}
      footer={
        <>
          <Button type='button' variant='outline' onClick={handleClose}>
            Cancel
          </Button>

          <LoadingButton
            type='button'
            variant='outline-primary'
            isLoading={upsertCalendarEventAction.isExecuting && intent === 'save-new'}
            disabled={upsertCalendarEventAction.isExecuting}
            onClick={() => {
              setIntent('save-new')
              form.handleSubmit(handleSubmit)()
            }}
          >
            <Icons.plus /> Save & New
          </LoadingButton>

          {/* //* the footer sits outside the form, so `form` is what wires the submit back to it */}
          <LoadingButton
            type='submit'
            form={FORM_ID}
            variant='default'
            isLoading={upsertCalendarEventAction.isExecuting && intent === 'save'}
            disabled={upsertCalendarEventAction.isExecuting}
            onClick={() => setIntent('save')}
          >
            <Icons.save /> Save
          </LoadingButton>
        </>
      }
    >
      <FormProvider {...form}>
        <form id={FORM_ID} onSubmit={form.handleSubmit(handleSubmit)}>
          <ScrollArea viewPortClassName='max-h-[60vh] [&>div]:block!' type='auto'>
            <FieldGroup className='px-3 py-1'>
              <Row gap={5}>
                <Column>
                  <InputField
                    control={form.control}
                    name='title'
                    label='Title'
                    isRequired
                    extendedProps={{ inputProps: { placeholder: 'Enter a title' } }}
                  />
                </Column>

                <Column md={12}>
                  <TextareaField control={form.control} name='description' label='Description' />
                </Column>

                <Column md={4}>
                  <ComboboxField
                    control={form.control}
                    type='Basic'
                    name='typeCode'
                    label='Type'
                    data={typesOptions}
                    isLoading={types.isLoading}
                    isRequired
                    description='Event type color determines the event color'
                  />
                </Column>

                <Column md={4}>
                  <DatePickerField
                    control={form.control}
                    name='startDate'
                    label='Start Date'
                    isRequired
                    isWithTime={!isAllDay}
                    extendedProps={{ disabledFuture: false }}
                  />
                </Column>

                <Column md={4}>
                  <DatePickerField
                    control={form.control}
                    name='endDate'
                    label='End Date'
                    isRequired
                    isWithTime={!isAllDay}
                    extendedProps={{ disabledFuture: false }}
                  />
                </Column>

                <Column md={12}>
                  <SwitchField control={form.control} name='isAllDay' label='All day' description='The event covers whole days, no time' />
                </Column>

                <Column>
                  <ComboboxField
                    control={form.control}
                    type='Multiple'
                    name='participantCodes'
                    label='Participants'
                    data={userOptions}
                    isLoading={users.isLoading}
                  />
                </Column>

                <Column md={4}>
                  <InputField
                    control={form.control}
                    name='leadCode'
                    label='Lead'
                    placeholder='Click to pick a lead'
                    isWithAddon
                    extendedProps={{
                      inputGroupInputProps: { readOnly: true, className: 'cursor-pointer', onClick: () => setIsLeadPickerOpen(true) },
                      inputGroupAddonProps: {
                        align: 'inline-end',
                        children: leadCode ? (
                          <InputGroupButton size='icon-xs' aria-label='Clear lead' onClick={() => setLead(null)}>
                            <Icons.x />
                          </InputGroupButton>
                        ) : null
                      }
                    }}
                  />
                </Column>

                <Column md={8}>
                  <InputField
                    control={form.control}
                    name='leadName'
                    label='Lead Name'
                    description='Filled from the selected lead'
                    extendedProps={{ inputProps: { readOnly: true, disabled: true } }}
                  />
                </Column>

                <Column>
                  <InputField control={form.control} name='link' label='Link' placeholder='https://' />
                </Column>

                <Column md={12}>
                  <TextareaField control={form.control} name='notes' label='Notes' />
                </Column>
              </Row>
            </FieldGroup>
          </ScrollArea>
        </form>
      </FormProvider>

      <LeadPickerModal
        isOpen={isLeadPickerOpen}
        selectedCode={leadCode ? String(leadCode) : null}
        onSelect={handleSelectLead}
        onClose={() => setIsLeadPickerOpen(false)}
      />
    </Modal>
  )
}
