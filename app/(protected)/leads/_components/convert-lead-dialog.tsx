'use client'

import { useMemo } from 'react'
import { toast } from 'sonner'
import { useAction } from 'next-safe-action/hooks'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import { convertLead, LeadWithInclude } from '@/actions/lead'
import { ConvertLeadForm, convertLeadFormSchema } from '@/schema/lead'
import { toConvertLeadFormValues } from '@/lib/lead'
import { logger } from '@/lib/logger'
import { withCurrentOption } from '@/lib/form'
import Modal from '@/components/modal'
import SapLiveBadge from '@/components/sap-live-badge'
import { Row } from '@/components/row'
import { Column } from '@/components/column'
import InputField from '@/components/forms/input-field'
import SwitchField from '@/components/forms/switch-field'
import LoadingButton from '@/components/forms/button-field'
import ReadOnlyField from '@/components/read-only-field'
import ReadOnlyFieldHeader from '@/components/read-only-field-header'
import { ComboboxField } from '@/components/forms/combobox-field'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/icons'
import { FieldGroup } from '@/components/ui/field'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useBusinessPartnerLookups, useStatesByCountry } from '@/hooks/safe-actions/business-partner'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { ALL_CURRENCIES, COMPANY_PRIVATE_OPTIONS, NO_SALES_EMPLOYEE_CODE } from '@/constants/business-partner'

type ConvertLeadDialogProps = {
  isOpen: boolean
  lead: LeadWithInclude
  onClose: () => void
  onSuccess: () => void
}

const FORM_ID = 'convert-lead-form'

export default function ConvertLeadDialog({ isOpen, lead, onClose, onSuccess }: ConvertLeadDialogProps) {
  const values = useMemo(() => toConvertLeadFormValues(lead), [lead])

  const form = useForm({ mode: 'onChange', values, resolver: zodResolver(convertLeadFormSchema) })

  const [hasAddress, hasContact, country] = useWatch({ control: form.control, name: ['hasAddress', 'hasContact', 'address.Country'] })

  const states = useStatesByCountry(country)

  const lookups = useBusinessPartnerLookups()

  const convertLeadAction = useAction(convertLead)

  const guardSubmit = useSubmitGuard()

  const groupOptions = useMemo(
    () =>
      lookups.data.groups
        .filter((g) => g.Type === 'bbpgt_CustomerGroup')
        .map((g) => ({ value: String(g.Code), label: g.Name, code: g.Code })),
    [lookups.data.groups]
  )

  const currencyOptions = useMemo(
    () =>
      [ALL_CURRENCIES, ...lookups.data.currencies].map((c) => ({
        value: c.Code,
        label: c.Code === ALL_CURRENCIES.Code ? c.Name : `${c.Code} - ${c.Name}`,
        code: c.Code
      })),
    [lookups.data.currencies]
  )

  const companyPrivateOptions = useMemo(() => COMPANY_PRIVATE_OPTIONS.map((o) => ({ ...o })), [])

  //* active sap sales employees, the lead's own one stays selectable
  const salesPersonOptions = useMemo(() => {
    const toOption = (s: (typeof lookups.data.salesPersons)[number]) => ({
      value: String(s.SalesEmployeeCode),
      label: s.SalesEmployeeName,
      code: s.SalesEmployeeCode,
      isActive: s.Active === 'tYES'
    })

    const current = lookups.data.salesPersons.find((s) => s.SalesEmployeeCode === lead.salesPersonCode)
    const active = lookups.data.salesPersons
      .filter((s) => s.Active === 'tYES' || s.SalesEmployeeCode === NO_SALES_EMPLOYEE_CODE)
      .map(toOption)

    return withCurrentOption(active, current ? toOption(current) : null)
  }, [lookups.data.salesPersons, lead.salesPersonCode])

  const countryOptions = useMemo(
    () => lookups.data.countries.map((c) => ({ value: c.Code, label: c.Name, code: c.Code })),
    [lookups.data.countries]
  )
  const stateOptions = useMemo(() => states.data.map((s) => ({ value: s.Code, label: s.Name, code: s.Code })), [states.data])

  const handleSubmit = guardSubmit(async (formValues: ConvertLeadForm) => {
    try {
      const response = await convertLeadAction.executeAsync(formValues)
      const result = response?.data

      if (!result || result.error) {
        toast.error(result?.message ?? 'Something went wrong! Please try again later.')
        return
      }

      toast.success(result.message)
      onSuccess()
    } catch (err: any) {
      logger.error(err, '[CONVERT_LEAD_DIALOG_HANDLE_SUBMIT_ERROR]:')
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
      title={
        <>
          Convert to Customer <SapLiveBadge />
        </>
      }
      description={`SAP lead ${lead.cardCode} becomes a customer with these details. The lead itself keeps its own values.`}
      onClose={onClose}
      extendedProps={{ dialogTitleProps: { className: 'flex items-center gap-2' } }}
      footer={
        <>
          <Button type='button' variant='outline' onClick={onClose} disabled={convertLeadAction.isExecuting}>
            Cancel
          </Button>

          {/* //* the footer sits outside the form, so `form` is what wires the submit back to it */}
          <LoadingButton type='submit' form={FORM_ID} isLoading={convertLeadAction.isExecuting}>
            <Icons.handshake /> Convert
          </LoadingButton>
        </>
      }
    >
      <FormProvider {...form}>
        <form id={FORM_ID} onSubmit={form.handleSubmit(handleSubmit)}>
          <ScrollArea viewPortClassName='max-h-[65vh] [&>div]:block!' type='auto'>
            <FieldGroup className='px-3 py-1'>
              <Row gap={5}>
                <Column>
                  <ReadOnlyFieldHeader title='General' description='The customer details sent to SAP' />
                  <Separator className='mt-4' />
                </Column>

                <Column md={6}>
                  <InputField control={form.control} name='CardName' label='Name' isRequired />
                </Column>

                <Column md={6}>
                  <ReadOnlyField title='BP Type' value='Customer' />
                </Column>

                <Column md={6}>
                  <ComboboxField
                    key={`group-${lookups.isLoaded}`}
                    control={form.control}
                    type='Basic'
                    name='GroupCode'
                    label='Customer Group'
                    data={groupOptions}
                    isLoading={lookups.isLoading}
                    isRequired
                  />
                </Column>

                <Column md={6}>
                  <ComboboxField
                    key={`currency-${lookups.isLoaded}`}
                    control={form.control}
                    type='Basic'
                    name='Currency'
                    label='Currency'
                    data={currencyOptions}
                    isLoading={lookups.isLoading}
                  />
                </Column>

                <Column md={6}>
                  <InputField control={form.control} name='FederalTaxID' label='Tax ID' />
                </Column>

                <Column md={6}>
                  <ComboboxField
                    control={form.control}
                    type='Basic'
                    name='CompanyPrivate'
                    label='Type of Business'
                    data={companyPrivateOptions}
                    isRequired
                  />
                </Column>

                <Column md={6}>
                  <ComboboxField
                    key={`sales-person-${lookups.isLoaded}`}
                    control={form.control}
                    type='Basic'
                    name='SalesPersonCode'
                    label='Sales Employee'
                    data={salesPersonOptions}
                    isLoading={lookups.isLoading}
                  />
                </Column>

                <Column md={6}>
                  <InputField control={form.control} name='EmailAddress' label='E-Mail' />
                </Column>

                <Column md={6}>
                  <InputField control={form.control} name='Phone1' label='Tel 1' />
                </Column>

                <Column md={6}>
                  <InputField control={form.control} name='Phone2' label='Tel 2' />
                </Column>

                <Column md={6}>
                  <InputField control={form.control} name='Cellular' label='Mobile Phone' />
                </Column>

                <Column md={6}>
                  <InputField control={form.control} name='Website' label='Website' />
                </Column>

                <Column>
                  <Separator className='mt-3 mb-4' />
                  <ReadOnlyFieldHeader title='Bill To Address' description='Sent as the default bill-to address' />
                </Column>

                <Column>
                  <SwitchField control={form.control} name='hasAddress' label='Send an address' layout='choice-card' />
                </Column>

                {hasAddress && (
                  <>
                    <Column md={6}>
                      <InputField control={form.control} name='address.AddressName' label='Address ID' isRequired />
                    </Column>

                    <Column md={6}>
                      <InputField control={form.control} name='address.Street' label='Street / PO Box' />
                    </Column>

                    <Column md={6}>
                      <InputField control={form.control} name='address.Block' label='Block' />
                    </Column>

                    <Column md={6}>
                      <InputField control={form.control} name='address.City' label='City' />
                    </Column>

                    <Column md={6}>
                      <ComboboxField
                        key={`country-${lookups.isLoaded}`}
                        control={form.control}
                        type='Basic'
                        name='address.Country'
                        label='Country/Region'
                        data={countryOptions}
                        isLoading={lookups.isLoading}
                        callback={() => form.setValue('address.State', '')} //* states belong to one country
                      />
                    </Column>

                    <Column md={6}>
                      <ComboboxField
                        key={`${country}-${stateOptions.length}`} //! remount once states arrive, the input keeps the text it mounted with
                        control={form.control}
                        type='Basic'
                        name='address.State'
                        label='State'
                        data={stateOptions}
                        isLoading={states.isLoading}
                      />
                    </Column>

                    <Column md={6}>
                      <InputField control={form.control} name='address.ZipCode' label='Zip Code' />
                    </Column>
                  </>
                )}

                <Column>
                  <Separator className='mt-3 mb-4' />
                  <ReadOnlyFieldHeader title='Contact Person' description='Sent as the default contact person' />
                </Column>

                <Column>
                  <SwitchField control={form.control} name='hasContact' label='Send a contact person' layout='choice-card' />
                </Column>

                {hasContact && (
                  <>
                    <Column md={6}>
                      <InputField control={form.control} name='contact.Name' label='Contact ID' isRequired />
                    </Column>

                    <Column md={6}>
                      <InputField control={form.control} name='contact.Position' label='Position' />
                    </Column>

                    <Column md={6}>
                      <InputField control={form.control} name='contact.E_Mail' label='E-Mail' />
                    </Column>

                    <Column md={6}>
                      <InputField control={form.control} name='contact.Phone1' label='Tel 1' />
                    </Column>

                    <Column md={6}>
                      <InputField control={form.control} name='contact.MobilePhone' label='Mobile Phone' />
                    </Column>
                  </>
                )}
              </Row>
            </FieldGroup>
          </ScrollArea>
        </form>
      </FormProvider>
    </Modal>
  )
}
