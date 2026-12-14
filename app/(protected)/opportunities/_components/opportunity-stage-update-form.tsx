'use client'

import { useMemo } from 'react'
import { toast } from 'sonner'
import { useAction } from 'next-safe-action/hooks'
import { FormProvider, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import { Icons } from '@/components/icons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import Modal from '@/components/modal'
import { FieldGroup } from '@/components/ui/field'
import { Row } from '@/components/row'
import { Column } from '@/components/column'
import { ScrollArea } from '@/components/ui/scroll-area'
import { ComboboxField } from '@/components/forms/combobox-field'
import TextareaField from '@/components/forms/textarea-field'
import LoadingButton from '@/components/forms/button-field'
import ReadOnlyField from '@/components/read-only-field'
import { logger } from '@/lib/logger'
import { toFormOption, toFormOptions, withCurrentOption } from '@/lib/form'
import { toBadgeVariant } from '@/lib/color'
import { useRefOpportunityStages } from '@/hooks/safe-actions/reference-opportunity-stage'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { OpportunityRow } from '@/actions/opportunity'
import { OpportunityStageUpdateWithInclude, upsertOpportunityStageUpdate } from '@/actions/opportunity-stage-update'
import { type OpportunityStageUpdateForm, opportunityStageUpdateFormSchema } from '@/schema/stage-update'

const FORM_ID = 'opportunity-stage-update-form'

type OpportunityStageUpdateFormProps = {
  isOpen: boolean
  opportunity: Pick<OpportunityRow, 'code' | 'title' | 'stageCode' | 'stage'>
  stageUpdate: OpportunityStageUpdateWithInclude | null
  isLoading?: boolean
  presetStageCode?: string | null //* set by a kanban drop, the picker is locked to it
  onClose: () => void
  onSuccess: () => void
  onConflict?: () => void
}

const toStageLabel = (stage: { name: string; probability: number }) => `${stage.name} · ${stage.probability}%`

export default function OpportunityStageUpdateForm({
  isOpen,
  opportunity,
  stageUpdate,
  isLoading,
  presetStageCode,
  onClose,
  onSuccess,
  onConflict
}: OpportunityStageUpdateFormProps) {
  const isCreate = !stageUpdate

  const values = useMemo(
    () => ({
      opportunityCode: opportunity.code,
      newStageCode: stageUpdate?.newStageCode ?? presetStageCode ?? '',
      remarks: stageUpdate?.remarks ?? ''
    }),
    [opportunity, stageUpdate, presetStageCode]
  )

  const form = useForm({
    mode: 'onChange',
    values,
    resolver: zodResolver(opportunityStageUpdateFormSchema)
  })

  const stages = useRefOpportunityStages()

  const upsertStageUpdateAction = useAction(upsertOpportunityStageUpdate)

  const guardSubmit = useSubmitGuard()

  //* the picker lists live rows only, minus the stage the opportunity already sits on
  const stageOptions = useMemo(() => {
    const options = toFormOptions(
      stages.data.filter((stage) => stage.code !== opportunity.stageCode),
      toStageLabel
    )

    return withCurrentOption(options, stageUpdate?.newStage ? toFormOption(stageUpdate.newStage, toStageLabel) : null)
  }, [stages.data, opportunity.stageCode, stageUpdate])

  const handleSubmit = guardSubmit(async (formValues: OpportunityStageUpdateForm) => {
    try {
      const response = await upsertStageUpdateAction.executeAsync({ id: stageUpdate?.id ?? null, ...formValues })
      const result = response?.data

      if (result?.error) {
        if ('paths' in result && result.paths) {
          result.paths.forEach(({ field, message }) =>
            form.setError(field as keyof OpportunityStageUpdateForm, { type: 'custom', message })
          )
        }

        toast.error(result.message)

        //* the stage moved in another tab, close and let the caller reload
        if (result.status === 409) {
          onClose()
          onConflict?.()
        }

        return
      }

      toast.success(result?.message)

      //! close first, a refresh in the same tick swallows the closing navigation
      onClose()
      onSuccess()
    } catch (err: any) {
      logger.error(err, '[OPPORTUNITY_STAGE_UPDATE_FORM_HANDLE_SUBMIT_ERROR]:')
      toast.error('Something went wrong! Please try again later.')
    }
  })

  return (
    <Modal
      isOpen={isOpen}
      size='lg'
      isModal={false}
      isCloseOnEscape={false}
      isCloseOnOutsideClick={false}
      title={`${isCreate ? 'Update Stage of' : 'Edit Stage Update of'} ${opportunity.title}`}
      description={
        isCreate ? 'Move this opportunity to a new stage and record why' : 'Only the remarks of a recorded stage change can be revised'
      }
      onClose={onClose}
      extendedProps={{ dialogTitleProps: { className: 'leading-[1.375] wrap-anywhere' } }}
      footer={
        <>
          <Button type='button' variant='outline' onClick={onClose}>
            Cancel
          </Button>

          {/* //* the footer sits outside the form, so `form` is what wires the submit back to it */}
          <LoadingButton
            type='submit'
            form={FORM_ID}
            variant='default'
            isLoading={upsertStageUpdateAction.isExecuting}
            disabled={upsertStageUpdateAction.isExecuting || isLoading}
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
                <Column md={6}>
                  <ReadOnlyField
                    title={isCreate ? 'Current Stage' : 'Previous Stage'}
                    description={isCreate ? 'The stage this opportunity sits on today' : 'The stage recorded before this change'}
                    isLoading={isLoading}
                    value={
                      isCreate ? (
                        <Badge variant={toBadgeVariant(opportunity.stage.color)}>{toStageLabel(opportunity.stage)}</Badge>
                      ) : stageUpdate?.prevStage ? (
                        <Badge variant={toBadgeVariant(stageUpdate.prevStage.color)}>{toStageLabel(stageUpdate.prevStage)}</Badge>
                      ) : (
                        <span className='text-muted-foreground'>—</span>
                      )
                    }
                  />
                </Column>

                <Column md={6}>
                  {isCreate ? (
                    <ComboboxField
                      control={form.control}
                      type='Basic'
                      name='newStageCode'
                      label='New Stage'
                      data={stageOptions}
                      isLoading={stages.isLoading || isLoading}
                      isRequired
                      description={presetStageCode ? 'Set by where you dropped the card' : 'Closing stages fill a blank actual close date'}
                      extendedProps={{ comboboxInputProps: { disabled: !!presetStageCode } }}
                    />
                  ) : (
                    <ReadOnlyField
                      title='New Stage'
                      description='Recorded stage changes are history, not editable'
                      isLoading={isLoading}
                      value={
                        stageUpdate?.newStage && (
                          <Badge variant={toBadgeVariant(stageUpdate.newStage.color)}>{toStageLabel(stageUpdate.newStage)}</Badge>
                        )
                      }
                    />
                  )}
                </Column>

                <Column>
                  <TextareaField
                    control={form.control}
                    name='remarks'
                    label='Remarks'
                    placeholder='Any additional comments, remarks or notes about this change'
                    isAutoGrow
                    extendedProps={{ textareaProps: { rows: 4, disabled: isLoading } }}
                  />
                </Column>
              </Row>
            </FieldGroup>
          </ScrollArea>
        </form>
      </FormProvider>
    </Modal>
  )
}
