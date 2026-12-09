'use client'

import { useState } from 'react'
import { useWatch } from 'react-hook-form'

import { Row } from '@/components/row'
import { Column } from '@/components/column'
import { ComboboxField } from '@/components/forms/combobox-field'
import InputField from '@/components/forms/input-field'
import TextareaField from '@/components/forms/textarea-field'
import SwitchField from '@/components/forms/switch-field'
import DatePickerField from '@/components/forms/date-picker-field'
import RichTextEditorField from '@/components/forms/rich-text-editor-field'
import { FILE_ATTACHMENT_MODULES } from '@/constants/file-attachment'
import { InputGroupButton } from '@/components/ui/input-group'
import { Icons } from '@/components/icons'
import { LeadPickerModal, OpportunityPickerModal } from '@/app/(protected)/sales-quotations/_components/picker-modals'
import { type ActivityFormSetup } from '@/hooks/use-activity-form'
import type { ActivityWithInclude } from '@/actions/activity'
import type { OpportunityRow } from '@/actions/opportunity'
import type { LeadWithInclude } from '@/actions/lead'

type ActivityFormFieldsProps = {
  setup: ActivityFormSetup
  activity: ActivityWithInclude | null
  isLoading?: boolean
}

export default function ActivityFormFields({ setup, activity, isLoading }: ActivityFormFieldsProps) {
  const { form, isCreate, isTask, isOpportunityPicker, canAssign, options, loading } = setup

  const [isPickerOpen, setIsPickerOpen] = useState(false)
  const [isLeadPickerOpen, setIsLeadPickerOpen] = useState(false)

  const [isAllDay, opportunityCode, leadCode] = useWatch({ control: form.control, name: ['isAllDay', 'opportunityCode', 'leadCode'] })

  const setLead = (lead: { code: number; name: string } | null) => {
    form.setValue('leadCode', lead?.code ?? null, { shouldDirty: true })
    form.setValue('leadName', lead?.name ?? '')
  }

  //! a linked activity keeps its opportunity, a general one can be linked on edit
  const isOpportunityLocked = !isCreate && !!activity?.opportunityCode

  const handleClearOpportunity = () => {
    form.setValue('opportunityCode', null, { shouldDirty: true, shouldValidate: true })
    form.setValue('opportunityTitle', '')
  }

  const handleSelectOpportunity = (opportunity: OpportunityRow) => {
    form.setValue('opportunityCode', opportunity.code, { shouldDirty: true, shouldValidate: true })
    form.setValue('opportunityTitle', opportunity.title)

    //* the opportunity brings its own lead
    if (!isTask) setLead(null)

    setIsPickerOpen(false)
  }

  const handleSelectLead = (lead: LeadWithInclude) => {
    setLead(lead)
    setIsLeadPickerOpen(false)
  }

  return (
    <Row gap={5}>
      {isOpportunityPicker && (
        <>
          <Column md={3}>
            <InputField
              control={form.control}
              name='opportunityCode'
              label='Opportunity'
              placeholder='Click to pick an opportunity'
              description={isOpportunityLocked ? 'An activity stays on the opportunity it was logged on' : 'Leave blank for a general activity'}
              isWithAddon
              extendedProps={{
                inputGroupInputProps: {
                  readOnly: true,
                  disabled: isOpportunityLocked || isLoading,
                  className: 'cursor-pointer',
                  onClick: () => setIsPickerOpen(true)
                },
                inputGroupAddonProps: {
                  align: 'inline-end',
                  children:
                    opportunityCode && !isOpportunityLocked ? (
                      <InputGroupButton size='icon-xs' aria-label='Clear opportunity' onClick={handleClearOpportunity}>
                        <Icons.x />
                      </InputGroupButton>
                    ) : null
                }
              }}
            />
          </Column>

          <Column md={9}>
            <InputField
              control={form.control}
              name='opportunityTitle'
              label='Opportunity Title'
              description={isOpportunityLocked ? undefined : 'Filled from the selected opportunity'}
              extendedProps={{ inputProps: { readOnly: true, disabled: true } }}
            />
          </Column>

          <OpportunityPickerModal
            isOpen={isPickerOpen}
            selectedCode={opportunityCode ? String(opportunityCode) : null}
            onSelect={handleSelectOpportunity}
            onClose={() => setIsPickerOpen(false)}
          />
        </>
      )}

      <Column>
        <InputField control={form.control} name='title' label='Title' isRequired />
      </Column>

      <Column>
        <TextareaField
          control={form.control}
          name='description'
          label='Description'
          description='A short summary, shown in the list'
          isAutoGrow
          extendedProps={{ textareaProps: { rows: 2 } }}
        />
      </Column>

      {isTask ? (
        <>
          <Column md={6}>
            <DatePickerField control={form.control} name='dueDate' label='Due' isWithTime={!isAllDay} isRequired />
          </Column>

          <Column md={6}>
            <SwitchField control={form.control} name='isAllDay' label='All day' description='Due any time that day' />
          </Column>

          <Column md={6}>
            <ComboboxField
              control={form.control}
              type='Basic'
              name='priorityCode'
              label='Priority'
              data={options.priorityOptions}
              isLoading={loading.priorities}
              isRequired
            />
          </Column>

          <Column md={6}>
            <ComboboxField
              control={form.control}
              type='Basic'
              name='assigneeCode'
              label='Assigned To'
              description={canAssign ? undefined : 'Only users who can assign may change this'}
              data={options.userOptions}
              isLoading={loading.users}
              isRequired
              extendedProps={{ comboboxInputProps: { disabled: !canAssign } }}
            />
          </Column>
        </>
      ) : (
        <>
          <Column md={6}>
            <ComboboxField
              control={form.control}
              type='Basic'
              name='typeCode'
              label='Event Type'
              data={options.eventTypeOptions}
              isLoading={loading.eventTypes}
              isRequired
            />
          </Column>

          <Column md={6}>
            <SwitchField control={form.control} name='isAllDay' label='All day' description='Covers whole days' />
          </Column>

          <Column md={6}>
            <DatePickerField control={form.control} name='startDate' label='Start' isWithTime={!isAllDay} isRequired />
          </Column>

          <Column md={6}>
            <DatePickerField control={form.control} name='endDate' label='End' isWithTime={!isAllDay} isRequired />
          </Column>

          <Column>
            <ComboboxField
              control={form.control}
              type='Multiple'
              name='participantCodes'
              label='Participants'
              data={options.userOptions}
              isLoading={loading.users}
            />
          </Column>

          {/* //* only a general event picks a lead, an opportunity brings its own */}
          {!opportunityCode && (
            <>
              <Column md={3}>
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

              <Column md={9}>
                <InputField
                  control={form.control}
                  name='leadName'
                  label='Lead Name'
                  description='Filled from the selected lead'
                  extendedProps={{ inputProps: { readOnly: true, disabled: true } }}
                />
              </Column>

              <LeadPickerModal
                isOpen={isLeadPickerOpen}
                selectedCode={leadCode ? String(leadCode) : null}
                onSelect={handleSelectLead}
                onClose={() => setIsLeadPickerOpen(false)}
              />
            </>
          )}

          <Column>
            <InputField control={form.control} name='link' label='Link' placeholder='https://' />
          </Column>
        </>
      )}

      <Column>
        <RichTextEditorField
          control={form.control}
          name='body'
          label='Body'
          uploadKey={FILE_ATTACHMENT_MODULES.ACTIVITIES}
          referenceId={activity ? String(activity.code) : undefined}
        />
      </Column>
    </Row>
  )
}
