'use client'

import { useParams } from 'next/navigation'
import { useRouter } from 'nextjs-toploader/app'
import { toast } from 'sonner'
import { useAction } from 'next-safe-action/hooks'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { useMemo } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'

import { LeadWithInclude, upsertLead } from '@/actions/lead'
import { PageMetadata } from '@/types/common'
import { type LeadForm, leadFormSchema } from '@/schema/lead'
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
import ContentWrapper from '@/components/content-wrapper'
import LoadingButton from '@/components/forms/button-field'
import { ComboboxField } from '@/components/forms/combobox-field'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import CanView from '@/components/rbac/can-view'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { LEAD_STAGE_CODES } from '@/constants/lead'
import { useRefCommons } from '@/hooks/safe-actions/references'
import { useRefLeadStages } from '@/hooks/safe-actions/reference-lead-stage'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { useUsers } from '@/hooks/safe-actions/user'
import { useBusinessPartnerLookups, useStatesByCountry } from '@/hooks/safe-actions/business-partner'
import { useSubmitIntent } from '@/hooks/use-submit-intent'
import { getRefDefaultValue, toFormOption, toFormOptions, withCurrentOption } from '@/lib/form'
import { delay } from '@/lib/utils'
import { logger } from '@/lib/logger'

type LeadFormProps = { pageMetaData: PageMetadata; lead: LeadWithInclude | null; currentUserCode: number | null }

type RefRecord = { code: string; name: string; isActive: boolean; deletedAt: Date | null }

//* a reference picker lists live rows, the record's own row stays selectable
function toRefOptions(rows: RefRecord[], current?: RefRecord | null) {
  return withCurrentOption(toFormOptions(rows), current ? toFormOption(current) : null)
}

//* reference codes are left blank here, the form fills them from each reference's default
const EMPTY_LEAD: Omit<LeadForm, 'stageCode' | 'priorityCode' | 'handledByCode'> = {
  code: -1,
  name: '',
  legacyCode: '',
  contactName: '',
  contactPosition: '',
  tel1: '',
  tel2: '',
  mobilePhone: '',
  email: '',
  website: '',
  industryCode: '',
  addressName: '',
  street: '',
  block: '',
  city: '',
  state: '',
  zipCode: '',
  country: '',
  sourceCode: '',
  preferredContactMethodCode: '',
  salesPersonCode: null,
  salesPersonName: '',
  freelancePartner: '',
  mainProblemToSolve: '',
  remark: ''
}

export default function LeadForm({ pageMetaData, lead, currentUserCode }: LeadFormProps) {
  const router = useRouter()

  const { code } = useParams() as { code: string }

  const isCreate = code === 'add' || !lead

  //* the defaults read these, so they load before the values memo
  const stages = useRefLeadStages()
  const priorities = useRefCommons('RefPriority')
  const industries = useRefCommons('RefIndustry')
  const sources = useRefCommons('RefSource')
  const contactMethods = useRefCommons('RefContactMethod')

  const defaultValues = useMemo<LeadForm>(
    () => ({
      ...EMPTY_LEAD,
      stageCode: getRefDefaultValue(stages.data, 'code') ?? '',
      priorityCode: getRefDefaultValue(priorities.data, 'code') ?? '',
      industryCode: getRefDefaultValue(industries.data, 'code') ?? '',
      sourceCode: getRefDefaultValue(sources.data, 'code') ?? '',
      preferredContactMethodCode: getRefDefaultValue(contactMethods.data, 'code') ?? '',
      handledByCode: currentUserCode
    }),
    [stages.data, priorities.data, industries.data, sources.data, contactMethods.data, currentUserCode]
  )

  const values = useMemo(() => {
    if (lead) {
      const { code, name, stageCode, handledByCode, salesPersonCode } = lead
      const text = Object.fromEntries(Object.keys(EMPTY_LEAD).map((key) => [key, (lead as any)[key] ?? ''])) as LeadForm

      return { ...text, code, name, stageCode, priorityCode: lead.priorityCode ?? '', handledByCode, salesPersonCode }
    }

    if (isCreate) return defaultValues
  }, [isCreate, lead, defaultValues])

  const form = useForm({
    mode: 'onChange',
    values,
    resetOptions: { keepDirtyValues: true },
    resolver: zodResolver(leadFormSchema)
  })

  const [country, stageCode] = useWatch({ control: form.control, name: ['country', 'stageCode'] })
  const states = useStatesByCountry(country)

  const users = useUsers()
  const lookups = useBusinessPartnerLookups()

  const upsertLeadAction = useAction(upsertLead)

  const { intent, setIntent, consumeIntent } = useSubmitIntent()

  const guardSubmit = useSubmitGuard()

  //* a new lead in this stage goes to sap right away
  const isSapLeadCreated = isCreate && !!stages.data.find((stage) => stage.code === stageCode)?.shouldCreateSapLead

  //* converted is set by convert to customer only
  const stageOptions = useMemo(
    () =>
      toRefOptions(
        stages.data.filter((stage) => stage.code !== LEAD_STAGE_CODES.CONVERTED),
        lead?.stage
      ),
    [stages.data, lead]
  )
  const industryOptions = useMemo(() => toRefOptions(industries.data, lead?.industry), [industries.data, lead])
  const sourceOptions = useMemo(() => toRefOptions(sources.data, lead?.source), [sources.data, lead])
  const priorityOptions = useMemo(() => toRefOptions(priorities.data, lead?.priority), [priorities.data, lead])
  const contactMethodOptions = useMemo(() => toRefOptions(contactMethods.data, lead?.preferredContactMethod), [contactMethods.data, lead])

  const userOptions = useMemo(
    () => withCurrentOption(toFormOptions(users.data), lead?.handledBy ? toFormOption(lead.handledBy) : null),
    [users.data, lead]
  )

  //* active sap sales employees, a saved inactive one stays selectable
  const salesPersonOptions = useMemo(() => {
    const toOption = (s: (typeof lookups.data.salesPersons)[number]) => ({
      value: String(s.SalesEmployeeCode),
      label: s.SalesEmployeeName,
      //* the plain name, the label may carry an (Inactive) tag
      name: s.SalesEmployeeName,
      code: s.SalesEmployeeCode,
      isActive: s.Active === 'tYES'
    })

    const current = lead?.salesPersonCode
      ? (lookups.data.salesPersons.find((s) => s.SalesEmployeeCode === lead.salesPersonCode) ?? {
          SalesEmployeeCode: lead.salesPersonCode,
          SalesEmployeeName: lead.salesPersonName ?? String(lead.salesPersonCode),
          Active: 'tNO' as const
        })
      : null

    const active = lookups.data.salesPersons.filter((s) => s.Active === 'tYES' && s.SalesEmployeeCode >= 0).map(toOption)

    return withCurrentOption(active, current ? toOption(current) : null)
  }, [lookups.data.salesPersons, lead])

  const countryOptions = useMemo(
    () => lookups.data.countries.map((c) => ({ value: c.Code, label: c.Name, code: c.Code })),
    [lookups.data.countries]
  )
  const stateOptions = useMemo(() => states.data.map((s) => ({ value: s.Code, label: s.Name, code: s.Code })), [states.data])

  const handleSubmit = guardSubmit(async (formValues: LeadForm) => {
    const submitIntent = consumeIntent()

    try {
      const response = await upsertLeadAction.executeAsync(formValues)
      const result = response?.data

      if (result?.error) {
        if ('paths' in result && result.paths && result.paths.length > 0) {
          result.paths.forEach((path) => form.setError(path.field as keyof LeadForm, { type: 'custom', message: path.message }))
        }

        toast.error(result.message)
        return
      }

      toast.success(result?.message)

      const savedLead = result && 'data' in result ? result.data?.lead : null

      if (savedLead) {
        router.refresh()

        //* save and new stays on a blank form, editing hands off to the add page
        if (submitIntent === 'save-new') {
          //* overrides the form-level option so the fields clear
          if (isCreate) form.reset(defaultValues, { keepDirtyValues: false })
          else router.push('/leads/add')

          return
        }

        await delay(1500)

        if (isCreate) router.push('/leads')
        else router.push(`/leads/${savedLead.code}`)
      }
    } catch (err: any) {
      logger.error(err, '[LEAD_FORM_HANDLE_SUBMIT_ERROR]:')
      toast.error('Something went wrong! Please try again later.')
    }
  })

  return (
    <FormProvider {...form}>
      <form className='flex h-full w-full flex-1 flex-col gap-5' onSubmit={form.handleSubmit(handleSubmit)}>
        <Header title={pageMetaData.title} description={pageMetaData.description}>
          <div className='ml-auto flex items-center gap-2'>
            <TooltipWrapper label='Back'>
              <Button type='button' variant='outline' onClick={() => router.push('/leads')}>
                <Icons.arrowLeft /> Back
              </Button>
            </TooltipWrapper>

            <CanView subject={PERMISSIONS_CODES.LEADS} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
              <TooltipWrapper label='Save & New'>
                {/* //* not a submit button, it would become the form's default and take over the enter key */}
                <LoadingButton
                  type='button'
                  variant='outline-primary'
                  isLoading={upsertLeadAction.isExecuting && intent === 'save-new'}
                  disabled={upsertLeadAction.isExecuting}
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
                isLoading={upsertLeadAction.isExecuting && intent === 'save'}
                disabled={upsertLeadAction.isExecuting}
                onClick={() => setIntent('save')}
              >
                <Icons.save /> Save
              </LoadingButton>
            </TooltipWrapper>

            {lead && (
              <DropdownMenu>
                <TooltipWrapper label='More Options'>
                  <DropdownMenuTrigger asChild>
                    <Button variant='ghost' size='icon-lg'>
                      <Icons.ellipsisVertical />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipWrapper>

                <DropdownMenuContent className='w-auto min-w-20' align='end'>
                  <CanView subject={PERMISSIONS_CODES.LEADS} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
                    <DropdownMenuItem onClick={() => router.push('/leads/add')}>
                      <Icons.plus /> Add
                    </DropdownMenuItem>
                  </CanView>

                  <CanView subject={PERMISSIONS_CODES.LEADS} action={PERMISSIONS_ALLOWED_ACTIONS.VIEW}>
                    <DropdownMenuItem onClick={() => router.push(`/leads/${lead.code}/view`)}>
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
                  <ReadOnlyFieldHeader title='Details' description='Who the lead is and how to reach them' />
                  <Separator className='mt-4' />
                </Column>

                <Column md={6} lg={3}>
                  <InputField
                    control={form.control}
                    name='name'
                    label='Name'
                    description={lead?.cardCode ? `Also the name of SAP lead ${lead.cardCode}` : undefined}
                    isRequired
                  />
                </Column>

                <Column md={6} lg={3}>
                  <InputField control={form.control} name='legacyCode' label='Legacy ID' description='ID from the old system' />
                </Column>

                <Column md={6} lg={3}>
                  <InputField control={form.control} name='contactName' label='Contact Name' />
                </Column>

                <Column md={6} lg={3}>
                  <InputField control={form.control} name='contactPosition' label='Contact Position' />
                </Column>

                <Column md={6} lg={3}>
                  <ComboboxField
                    control={form.control}
                    type='Basic'
                    name='industryCode'
                    label='Industry'
                    data={industryOptions}
                    isLoading={industries.isLoading}
                  />
                </Column>

                <Column md={6} lg={3}>
                  <InputField control={form.control} name='email' label='Email' />
                </Column>

                <Column md={6} lg={3}>
                  <InputField control={form.control} name='website' label='Website' />
                </Column>

                <Column md={6} lg={3}>
                  <InputField control={form.control} name='tel1' label='Tel 1' />
                </Column>

                <Column md={6} lg={3}>
                  <InputField control={form.control} name='tel2' label='Tel 2' />
                </Column>

                <Column md={6} lg={3}>
                  <InputField control={form.control} name='mobilePhone' label='Mobile Phone' />
                </Column>

                <Column md={6} lg={3}>
                  <ComboboxField
                    control={form.control}
                    type='Basic'
                    name='preferredContactMethodCode'
                    label='Preferred Contact Method'
                    data={contactMethodOptions}
                    isLoading={contactMethods.isLoading}
                  />
                </Column>

                <Column>
                  <Separator className='mt-3 mb-4' />
                  <ReadOnlyFieldHeader title='Address' description="The lead's main address" />
                </Column>

                <Column md={6} lg={3}>
                  <InputField control={form.control} name='addressName' label='Address Name' />
                </Column>

                <Column md={6} lg={3}>
                  <InputField control={form.control} name='street' label='Street / PO Box' />
                </Column>

                <Column md={6} lg={3}>
                  <InputField control={form.control} name='block' label='Block' />
                </Column>

                <Column md={6} lg={3}>
                  <InputField control={form.control} name='city' label='City' />
                </Column>

                <Column md={6} lg={3}>
                  <ComboboxField
                    control={form.control}
                    type='Basic'
                    name='country'
                    label='Country/Region'
                    data={countryOptions}
                    isLoading={lookups.isLoading}
                    callback={() => form.setValue('state', '')} //* states belong to one country
                  />
                </Column>

                <Column md={6} lg={3}>
                  <ComboboxField
                    key={`${country}-${stateOptions.length}`} //! remount once states arrive, the input keeps the text it mounted with
                    control={form.control}
                    type='Basic'
                    name='state'
                    label='State'
                    data={stateOptions}
                    isLoading={states.isLoading}
                  />
                </Column>

                <Column md={6} lg={3}>
                  <InputField control={form.control} name='zipCode' label='Zip Code' />
                </Column>

                <Column>
                  <Separator className='mt-3 mb-4' />
                  <ReadOnlyFieldHeader title='Tracking' description='Where the lead stands and who owns it' />
                </Column>

                <Column md={6} lg={3}>
                  <ComboboxField
                    control={form.control}
                    type='Basic'
                    name='stageCode'
                    label='Stage'
                    description={isSapLeadCreated ? 'This will create the lead in SAP' : 'Change it with Update Stage on the view page'}
                    data={stageOptions}
                    isLoading={stages.isLoading}
                    isRequired
                    extendedProps={{ comboboxInputProps: { disabled: true } }}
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
                    name='handledByCode'
                    label='Handled By'
                    data={userOptions}
                    isLoading={users.isLoading}
                  />
                </Column>

                <Column md={6} lg={3}>
                  <ComboboxField
                    key={`sales-person-${lookups.isLoaded}`}
                    control={form.control}
                    type='Basic'
                    name='salesPersonCode'
                    label='Sales Employee'
                    description='Sent to SAP when the lead is converted'
                    data={salesPersonOptions}
                    isLoading={lookups.isLoading}
                    callback={(args) => form.setValue('salesPersonName', args?.item?.name ?? '')}
                  />
                </Column>

                <Column md={6} lg={3}>
                  <InputField control={form.control} name='freelancePartner' label='Freelance Partner' />
                </Column>

                <Column md={6}>
                  <TextareaField control={form.control} name='mainProblemToSolve' label='Main Problem To Solve' />
                </Column>

                <Column md={6}>
                  <TextareaField control={form.control} name='remark' label='Remark' />
                </Column>
              </Row>
            </FieldGroup>
          </ScrollArea>
        </ContentWrapper>
      </form>
    </FormProvider>
  )
}
