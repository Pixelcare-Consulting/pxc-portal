'use client'

import { useParams, useSearchParams } from 'next/navigation'
import { useRouter } from 'nextjs-toploader/app'
import { toast } from 'sonner'
import { useAction } from 'next-safe-action/hooks'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { useEffect, useMemo, useRef, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'

import { BusinessPartnerPickerRow, getOpportunityByCode, upsertOpportunity } from '@/actions/opportunity'
import { PageMetadata } from '@/types/common'
import { type OpportunityForm, opportunityFormSchema } from '@/schema/opportunity'
import Header from '@/components/header'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { FieldGroup } from '@/components/ui/field'
import { Row } from '@/components/row'
import { Column } from '@/components/column'
import ReadOnlyFieldHeader from '@/components/read-only-field-header'
import InputField from '@/components/forms/input-field'
import TextareaField from '@/components/forms/textarea-field'
import DatePickerField from '@/components/forms/date-picker-field'
import RadioGroupField from '@/components/forms/radio-group-field'
import ContentWrapper from '@/components/content-wrapper'
import LoadingButton from '@/components/forms/button-field'
import { ComboboxField } from '@/components/forms/combobox-field'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import CanView from '@/components/rbac/can-view'
import { BusinessPartnerPickerModal, LeadPickerModal } from '@/components/picker-modals'
import type { LeadWithInclude } from '@/actions/lead'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { ALL_CURRENCIES } from '@/constants/business-partner'
import { useRefCommons } from '@/hooks/safe-actions/references'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { useRefOpportunityStages } from '@/hooks/safe-actions/reference-opportunity-stage'
import { useUsers } from '@/hooks/safe-actions/user'
import { useBusinessPartnerLookups } from '@/hooks/safe-actions/business-partner'
import { useSubmitIntent } from '@/hooks/use-submit-intent'
import { getRefDefaultValue, toFormOption, toFormOptions, withCurrentOption } from '@/lib/form'
import { delay } from '@/lib/utils'
import { logger } from '@/lib/logger'

type OpportunityFormProps = {
  pageMetaData: PageMetadata
  opportunity: Awaited<ReturnType<typeof getOpportunityByCode>>
  currentUserCode: number | null
}

const LINK_TYPE_OPTIONS = [
  { value: 'LEAD', label: 'Lead' },
  { value: 'BP', label: 'Business Partner' }
]

export default function OpportunityForm({ pageMetaData, opportunity, currentUserCode }: OpportunityFormProps) {
  const router = useRouter()

  const { code } = useParams() as { code: string }

  const searchParams = useSearchParams()

  const isCreate = code === 'add' || !opportunity

  //* the defaults read these, so they load before the values memo
  const stages = useRefOpportunityStages()
  const priorities = useRefCommons('RefPriority')
  const sources = useRefCommons('RefSource')
  const products = useRefCommons('RefProductService')

  const defaultValues = useMemo<OpportunityForm>(() => {
    //* a lead's menu links here with the lead or its customer
    const prefillCardCode = searchParams.get('cardCode')
    const prefillLeadCode = Number(searchParams.get('leadCode')) || null
    const defaultProductCode = getRefDefaultValue(products.data, 'code')

    return {
      code: -1,
      linkType: prefillCardCode ? 'BP' : 'LEAD',
      leadCode: prefillCardCode ? null : prefillLeadCode,
      leadName: prefillCardCode ? '' : (searchParams.get('leadName') ?? ''),
      cardCode: prefillCardCode ?? '',
      cardName: searchParams.get('cardName') ?? '',
      title: '',
      description: '',
      contactName: '',
      stageCode: getRefDefaultValue(stages.data, 'code') ?? '',
      value: null,
      currency: '',
      expectedCloseDate: null,
      actualCloseDate: null,
      priorityCode: getRefDefaultValue(priorities.data, 'code') ?? '',
      sourceCode: getRefDefaultValue(sources.data, 'code') ?? '',
      ownerCode: currentUserCode ?? 0,
      productCodes: defaultProductCode ? [defaultProductCode] : []
    }
  }, [stages.data, priorities.data, sources.data, products.data, currentUserCode, searchParams])

  const values = useMemo<OpportunityForm | undefined>(() => {
    if (opportunity) {
      return {
        code: opportunity.code,
        linkType: opportunity.cardCode ? 'BP' : 'LEAD',
        leadCode: opportunity.leadCode,
        leadName: opportunity.lead?.name ?? '',
        cardCode: opportunity.cardCode ?? '',
        cardName: opportunity.cardName ?? '',
        title: opportunity.title,
        description: opportunity.description ?? '',
        contactName: opportunity.contactName ?? '',
        stageCode: opportunity.stageCode,
        value: opportunity.value === null ? null : Number(opportunity.value),
        currency: opportunity.currency ?? '',
        expectedCloseDate: opportunity.expectedCloseDate,
        actualCloseDate: opportunity.actualCloseDate,
        priorityCode: opportunity.priorityCode ?? '',
        sourceCode: opportunity.sourceCode ?? '',
        ownerCode: opportunity.ownerCode,
        productCodes: opportunity.products.map(({ productCode }) => productCode)
      }
    }

    if (isCreate) return defaultValues
  }, [isCreate, opportunity, defaultValues])

  const form = useForm({
    mode: 'onChange',
    values,
    resetOptions: { keepDirtyValues: true },
    resolver: zodResolver(opportunityFormSchema)
  })

  const [linkType, leadCode, cardCode, stageCode, currency] = useWatch({
    control: form.control,
    name: ['linkType', 'leadCode', 'cardCode', 'stageCode', 'currency']
  })

  const users = useUsers()
  const lookups = useBusinessPartnerLookups()

  const upsertOpportunityAction = useAction(upsertOpportunity)

  const { intent, setIntent, consumeIntent } = useSubmitIntent()

  const guardSubmit = useSubmitGuard()

  const [isPickerOpen, setIsPickerOpen] = useState(false)
  const [isLeadPickerOpen, setIsLeadPickerOpen] = useState(false)

  const previousLinkType = useRef(linkType)

  const selectedStage = stages.data.find((stage) => stage.code === stageCode)

  const stageOptions = useMemo(
    () =>
      withCurrentOption(
        toFormOptions(stages.data, (stage) => `${stage.name} · ${stage.probability}%`),
        opportunity?.stage ? toFormOption(opportunity.stage, (stage) => `${stage.name} · ${stage.probability}%`) : null
      ),
    [stages.data, opportunity]
  )

  const priorityOptions = useMemo(
    () => withCurrentOption(toFormOptions(priorities.data), opportunity?.priority ? toFormOption(opportunity.priority) : null),
    [priorities.data, opportunity]
  )

  const sourceOptions = useMemo(
    () => withCurrentOption(toFormOptions(sources.data), opportunity?.source ? toFormOption(opportunity.source) : null),
    [sources.data, opportunity]
  )

  //* every saved product stays selectable, even a deleted one
  const productOptions = useMemo(
    () =>
      (opportunity?.products ?? []).reduce(
        (options, { product }) => withCurrentOption(options, toFormOption(product)),
        toFormOptions(products.data)
      ),
    [products.data, opportunity]
  )

  const userOptions = useMemo(
    () => withCurrentOption(toFormOptions(users.data), opportunity?.owner ? toFormOption(opportunity.owner) : null),
    [users.data, opportunity]
  )

  const currencyOptions = useMemo(
    () => lookups.data.currencies.map((c) => ({ value: c.Code, label: `${c.Code} - ${c.Name}`, code: c.Code })),
    [lookups.data.currencies]
  )

  const handleSelectBusinessPartner = (row: BusinessPartnerPickerRow) => {
    setIsPickerOpen(false)

    form.setValue('cardCode', row.CardCode, { shouldValidate: true, shouldDirty: true })
    form.setValue('cardName', row.CardName, { shouldDirty: true })

    //* a bp on one currency fills a blank currency
    if (!currency && row.Currency && row.Currency !== ALL_CURRENCIES.Code) form.setValue('currency', row.Currency, { shouldDirty: true })
  }

  const handleSelectLead = (lead: LeadWithInclude) => {
    setIsLeadPickerOpen(false)

    form.setValue('leadCode', lead.code, { shouldValidate: true, shouldDirty: true })
    form.setValue('leadName', lead.name)
  }

  const handleSubmit = guardSubmit(async (formValues: OpportunityForm) => {
    const submitIntent = consumeIntent()

    try {
      const response = await upsertOpportunityAction.executeAsync(formValues)
      const result = response?.data

      if (result?.error) {
        if ('paths' in result && result.paths && result.paths.length > 0) {
          result.paths.forEach((path) => form.setError(path.field as keyof OpportunityForm, { type: 'custom', message: path.message }))
        }

        toast.error(result.message)
        return
      }

      toast.success(result?.message)

      const saved = result && 'data' in result ? result.data?.opportunity : null

      if (saved) {
        router.refresh()

        //* save and new stays on a blank form, editing hands off to the add page
        if (submitIntent === 'save-new') {
          //* overrides the form-level option so the fields clear
          if (isCreate) form.reset(defaultValues, { keepDirtyValues: false })
          else router.push('/opportunities/add')

          return
        }

        await delay(1500)

        if (isCreate) router.push('/opportunities')
        else router.push(`/opportunities/${saved.code}`)
      }
    } catch (err: any) {
      logger.error(err, '[OPPORTUNITY_FORM_HANDLE_SUBMIT_ERROR]:')
      toast.error('Something went wrong! Please try again later.')
    }
  })

  //* switching the link clears the other side, so only one is ever saved
  useEffect(() => {
    if (previousLinkType.current === linkType) return
    previousLinkType.current = linkType

    if (linkType === 'LEAD') {
      form.setValue('cardCode', '', { shouldDirty: true })
      form.setValue('cardName', '', { shouldDirty: true })
    } else {
      form.setValue('leadCode', null, { shouldDirty: true })
      form.setValue('leadName', '')
    }
  }, [linkType])

  return (
    <FormProvider {...form}>
      <form className='flex h-full w-full flex-1 flex-col gap-5' onSubmit={form.handleSubmit(handleSubmit)}>
        <Header title={pageMetaData.title} description={pageMetaData.description}>
          <div className='ml-auto flex items-center gap-2'>
            <TooltipWrapper label='Back'>
              <Button type='button' variant='outline' onClick={() => router.push('/opportunities')}>
                <Icons.arrowLeft /> Back
              </Button>
            </TooltipWrapper>

            <CanView subject={PERMISSIONS_CODES.OPPORTUNITIES} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
              <TooltipWrapper label='Save & New'>
                {/* //* not a submit button, it would become the form's default and take over the enter key */}
                <LoadingButton
                  type='button'
                  variant='outline-primary'
                  isLoading={upsertOpportunityAction.isExecuting && intent === 'save-new'}
                  disabled={upsertOpportunityAction.isExecuting}
                  onClick={() => {
                    setIntent('save-new')
                    form.handleSubmit(handleSubmit)()
                  }}
                >
                  <Icons.plus /> Save & New
                </LoadingButton>
              </TooltipWrapper>
            </CanView>

            <TooltipWrapper label='Save'>
              <LoadingButton
                type='submit'
                variant='default'
                isLoading={upsertOpportunityAction.isExecuting && intent === 'save'}
                disabled={upsertOpportunityAction.isExecuting}
                onClick={() => setIntent('save')}
              >
                <Icons.save /> Save
              </LoadingButton>
            </TooltipWrapper>

            {opportunity && (
              <DropdownMenu>
                <TooltipWrapper label='More Options'>
                  <DropdownMenuTrigger asChild>
                    <Button variant='ghost' size='icon-lg'>
                      <Icons.ellipsisVertical />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipWrapper>

                <DropdownMenuContent className='w-auto min-w-20' align='end'>
                  <CanView subject={PERMISSIONS_CODES.OPPORTUNITIES} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
                    <DropdownMenuItem onClick={() => router.push('/opportunities/add')}>
                      <Icons.plus /> Add
                    </DropdownMenuItem>
                  </CanView>

                  <CanView subject={PERMISSIONS_CODES.OPPORTUNITIES} action={PERMISSIONS_ALLOWED_ACTIONS.VIEW}>
                    <DropdownMenuItem onClick={() => router.push(`/opportunities/${opportunity.code}/view`)}>
                      <Icons.eye /> View
                    </DropdownMenuItem>
                  </CanView>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </Header>

        <ContentWrapper>
          <ScrollArea className='m-1 flex-1' type='auto'>
            <FieldGroup className='p-4'>
              <Row gap={5}>
                <Column>
                  <ReadOnlyFieldHeader title='Linked To' description='A portal lead, or a customer or supplier in SAP' />
                  <Separator className='mt-4' />
                </Column>

                <Column md={6} lg={3}>
                  <RadioGroupField
                    control={form.control}
                    name='linkType'
                    label='Link Type'
                    direction='horizontal'
                    data={LINK_TYPE_OPTIONS}
                    isRequired
                  />
                </Column>

                {linkType === 'LEAD' ? (
                  <>
                    <Column md={6} lg={3}>
                      <InputField
                        control={form.control}
                        name='leadCode'
                        label='Lead'
                        placeholder='Click to pick a lead'
                        description='Converted leads are picked as their customer'
                        isRequired
                        extendedProps={{
                          inputProps: { readOnly: true, className: 'cursor-pointer', onClick: () => setIsLeadPickerOpen(true) }
                        }}
                      />
                    </Column>

                    <Column md={6} lg={6}>
                      <InputField
                        control={form.control}
                        name='leadName'
                        label='Name'
                        description='Filled from the selected lead'
                        extendedProps={{ inputProps: { readOnly: true, disabled: true } }}
                      />
                    </Column>
                  </>
                ) : (
                  <>
                    <Column md={6} lg={3}>
                      <InputField
                        control={form.control}
                        name='cardCode'
                        label='Business Partner'
                        placeholder='Click to pick a business partner'
                        isRequired
                        extendedProps={{
                          inputProps: { readOnly: true, className: 'cursor-pointer', onClick: () => setIsPickerOpen(true) }
                        }}
                      />
                    </Column>

                    <Column md={6} lg={6}>
                      <InputField
                        control={form.control}
                        name='cardName'
                        label='Name'
                        description='Filled from the selected business partner'
                        extendedProps={{ inputProps: { readOnly: true, disabled: true } }}
                      />
                    </Column>
                  </>
                )}

                <Column>
                  <Separator className='mt-3 mb-4' />
                  <ReadOnlyFieldHeader title='Details' description='What the deal is about' />
                </Column>

                <Column md={6}>
                  <InputField control={form.control} name='title' label='Title' isRequired />
                </Column>

                <Column md={6}>
                  <InputField control={form.control} name='contactName' label='Contact Name' />
                </Column>

                <Column>
                  <ComboboxField
                    control={form.control}
                    type='Multiple'
                    name='productCodes'
                    label='Products & Services'
                    description='Leave blank when not sure yet'
                    data={productOptions}
                    isLoading={products.isLoading}
                  />
                </Column>

                <Column>
                  <TextareaField control={form.control} name='description' label='Description' />
                </Column>

                <Column>
                  <Separator className='mt-3 mb-4' />
                  <ReadOnlyFieldHeader title='Pipeline' description='Stage, value and dates' />
                </Column>

                <Column md={6} lg={3}>
                  <ComboboxField
                    control={form.control}
                    type='Basic'
                    name='stageCode'
                    label='Stage'
                    description={
                      selectedStage ? `Status: ${selectedStage.status}. Change it with Update Stage on the view page` : undefined
                    }
                    data={stageOptions}
                    isLoading={stages.isLoading}
                    isRequired
                    extendedProps={{ comboboxInputProps: { disabled: true } }}
                  />
                </Column>

                <Column md={6} lg={3}>
                  <InputField
                    control={form.control}
                    name='value'
                    label='Value'
                    extendedProps={{ inputProps: { type: 'number', min: 0, step: 'any' } }}
                  />
                </Column>

                <Column md={6} lg={3}>
                  <ComboboxField
                    key={`currency-${lookups.isLoaded}`}
                    control={form.control}
                    type='Basic'
                    name='currency'
                    label='Currency'
                    data={currencyOptions}
                    isLoading={lookups.isLoading}
                  />
                </Column>

                <Column md={6} lg={3}>
                  <ComboboxField
                    control={form.control}
                    type='Basic'
                    name='ownerCode'
                    label='Owner'
                    data={userOptions}
                    isLoading={users.isLoading}
                    isRequired
                  />
                </Column>

                <Column md={6} lg={3}>
                  <DatePickerField control={form.control} name='expectedCloseDate' label='Expected Close Date' />
                </Column>

                <Column md={6} lg={3}>
                  <DatePickerField
                    control={form.control}
                    name='actualCloseDate'
                    label='Actual Close Date'
                    description='Filled with today when a closing stage is saved'
                  />
                </Column>

                <Column md={6} lg={3}>
                  <ComboboxField
                    control={form.control}
                    type='Basic'
                    name='priorityCode'
                    label='Priority'
                    data={priorityOptions}
                    isLoading={priorities.isLoading}
                  />
                </Column>

                <Column md={6} lg={3}>
                  <ComboboxField
                    control={form.control}
                    type='Basic'
                    name='sourceCode'
                    label='Source'
                    data={sourceOptions}
                    isLoading={sources.isLoading}
                  />
                </Column>
              </Row>
            </FieldGroup>
          </ScrollArea>
        </ContentWrapper>
      </form>

      <BusinessPartnerPickerModal
        isOpen={isPickerOpen}
        selectedCode={cardCode || null}
        onSelect={handleSelectBusinessPartner}
        onClose={() => setIsPickerOpen(false)}
      />

      <LeadPickerModal
        isOpen={isLeadPickerOpen}
        selectedCode={leadCode ? String(leadCode) : null}
        onSelect={handleSelectLead}
        onClose={() => setIsLeadPickerOpen(false)}
      />
    </FormProvider>
  )
}
