'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { useRouter } from 'nextjs-toploader/app'
import { toast } from 'sonner'
import { format } from 'date-fns'
import { useAction } from 'next-safe-action/hooks'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import { QuotationOwner, upsertSalesQuotation } from '@/actions/sales-quotation'
import { BpDefaults, getBpDefaultsClient } from '@/actions/business-partner'
import { PageMetadata } from '@/types/common'
import { SapDocType, SapQuotation } from '@/types/sap'
import { type QuotationRow, type SalesQuotationForm as SalesQuotationFormValues, salesQuotationFormSchema } from '@/schema/sales-quotation'
import { ALL_CURRENCIES, NO_SALES_EMPLOYEE_CODE } from '@/constants/business-partner'
import {
  CURRENCY_TYPE_OPTIONS,
  CurrencyType,
  DOC_TYPE_OPTIONS,
  formatDocNo,
  toCurrencyType,
  toDocumentStatus
} from '@/constants/sales-document'
import { useCurrencyRates, useSalesQuotationLookups } from '@/hooks/safe-actions/sales-quotation'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { useSubmitIntent } from '@/hooks/use-submit-intent'
import { useConfirmAction } from '@/hooks/use-confirm-action'
import { withCurrentOption } from '@/lib/form'
import { getDefaultSalesQuotationValues, toSalesQuotationFormValues } from '@/lib/sales-quotation'
import { computeDocumentTotals, formatBpAddress, getVatRate, newLineRow } from '@/lib/sales-document'
import { delay } from '@/lib/utils'
import { logger } from '@/lib/logger'
import Header from '@/components/header'
import SapLiveBadge from '@/components/sap-live-badge'
import AlertModal from '@/components/alert-modal'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { FieldGroup } from '@/components/ui/field'
import { Row } from '@/components/row'
import { Column } from '@/components/column'
import ReadOnlyFieldHeader from '@/components/read-only-field-header'
import ReadOnlyField from '@/components/read-only-field'
import InputField from '@/components/forms/input-field'
import TextareaField from '@/components/forms/textarea-field'
import DatePickerField from '@/components/forms/date-picker-field'
import ContentWrapper from '@/components/content-wrapper'
import LoadingButton from '@/components/forms/button-field'
import { ComboboxField } from '@/components/forms/combobox-field'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import CanView from '@/components/rbac/can-view'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { EmployeeRow } from '@/actions/user-employee-profile'
import EmployeePickerModal from '@/app/(protected)/users/_components/employee-picker-modal'
import { SalesBpPickerModal } from '@/components/picker-modals'
import DocumentLinesTable from '@/components/sales-document/document-lines-table'
import DocumentTotals from '@/components/sales-document/document-totals'
import DocumentStatusBadge from '@/components/sales-document/document-status-badge'
import BpStatusBadge from '@/components/sales-document/bp-status-badge'
import { getBpStatus } from '@/lib/business-partner'

type SalesQuotationFormProps = {
  pageMetaData: PageMetadata
  salesQuotation: SapQuotation | null
  seriesName: string | null
  owner: QuotationOwner
  isAdmin: boolean
  database: { dbCode: string | null; name: string }
}

export default function SalesQuotationForm({
  pageMetaData,
  salesQuotation,
  seriesName,
  owner,
  isAdmin,
  database
}: SalesQuotationFormProps) {
  const router = useRouter()

  const { code } = useParams() as { code: string }

  const searchParams = useSearchParams()

  const isCreate = code === 'add' || !salesQuotation

  const defaultValues = useMemo(() => getDefaultSalesQuotationValues(owner), [owner.EmployeeID, owner.name])

  const values = useMemo(() => {
    if (salesQuotation) return toSalesQuotationFormValues(salesQuotation, owner.name)
    if (isCreate) return defaultValues
  }, [isCreate, salesQuotation, owner.name, defaultValues])

  const form = useForm({
    mode: 'onChange',
    values,
    resetOptions: { keepDirtyValues: true },
    resolver: zodResolver(salesQuotationFormSchema)
  })

  const [cardCode, docType, docCurrency, rows, ownerName] = useWatch({
    control: form.control,
    name: ['CardCode', 'DocType', 'DocCurrency', 'rows', 'OwnerName']
  })

  const currencyType = useWatch({ control: form.control, name: 'CurrencyType' })

  const [docDate, discountPercent] = useWatch({ control: form.control, name: ['DocDate', 'DiscountPercent'] })

  const upsertSalesQuotationAction = useAction(upsertSalesQuotation)
  const bpDefaultsAction = useAction(getBpDefaultsClient)

  const { intent, setIntent, consumeIntent } = useSubmitIntent()

  const guardSubmit = useSubmitGuard()

  const lookups = useSalesQuotationLookups()

  const [bp, setBp] = useState<BpDefaults | null>(null)
  const [isBpPickerOpen, setIsBpPickerOpen] = useState(false)
  const [isOwnerPickerOpen, setIsOwnerPickerOpen] = useState(false)

  const typeConfirm = useConfirmAction<SapDocType>()

  const isCurrencyTypeResolved = useRef(false)
  const isPrefillApplied = useRef(false)

  //* editing waits for the bp, its contacts and bill-to addresses fill the pickers
  const isBpLoading = bpDefaultsAction.isExecuting || (!!salesQuotation && !bp)

  //* an admin picks any employee, everyone else is set from their employee profile
  const ownerDescription = isAdmin
    ? 'Pick the employee who owns this quotation'
    : isCreate
      ? ownerName
        ? 'From your employee profile for this database'
        : 'No employee profile for this database'
      : 'Only an admin can change the owner'

  const { localCurrency, systemCurrency } = lookups.data
  const displayCurrency = docCurrency || localCurrency

  //* the quotation's currency and each line's own, at sap's rates on the posting date
  const lineCurrencies = (rows ?? []).flatMap((row) => (row.kind === 'line' && row.Currency ? [row.Currency] : []))
  const currencyRates = useCurrencyRates([displayCurrency ?? '', ...lineCurrencies], docDate ?? null)

  //* a bp on all currencies, or with none set, picks the code by hand like the sap client
  const isAnyBpCurrency = !bp?.Currency || bp.Currency === ALL_CURRENCIES.Code

  //* the bp's sap status on the posting date
  const bpDay = format(docDate ?? new Date(), 'yyyy-MM-dd')
  const bpStatus = bp ? getBpStatus(bp.status, bpDay) : null

  const status = salesQuotation ? toDocumentStatus(salesQuotation) : 'Open'

  const currencyTypeOptions = useMemo(() => CURRENCY_TYPE_OPTIONS.map((option) => ({ ...option, code: option.value })), [])

  //* every currency but local, for a bp that takes any currency
  const bpCurrencyOptions = useMemo(
    () =>
      lookups.data.currencies
        .filter((c) => c.Code !== localCurrency)
        .map((c) => ({ value: c.Code, label: `${c.Code} - ${c.Name}`, code: c.Code })),
    [lookups.data.currencies, localCurrency]
  )

  //* names the code the choice saves, the bp currency picker below says it when the code is picked by hand
  const currencyDescription = useMemo(() => {
    if (currencyType === 'bp' && isAnyBpCurrency) return undefined

    const code = currencyType === 'local' ? localCurrency : docCurrency
    if (!code) return undefined

    return `Quotation in ${code}`
  }, [currencyType, isAnyBpCurrency, localCurrency, docCurrency])

  //* active sales employees, a quotation already on an inactive one keeps it
  const salesPersonOptions = useMemo(() => {
    const toOption = (s: (typeof lookups.data.salesPersons)[number]) => ({
      value: String(s.SalesEmployeeCode),
      label: s.SalesEmployeeName,
      code: s.SalesEmployeeCode,
      isActive: s.Active === 'tYES'
    })

    const current = lookups.data.salesPersons.find((s) => s.SalesEmployeeCode === salesQuotation?.SalesPersonCode)
    const active = lookups.data.salesPersons
      .filter((s) => s.Active === 'tYES' || s.SalesEmployeeCode === NO_SALES_EMPLOYEE_CODE)
      .map(toOption)

    return withCurrentOption(active, current ? toOption(current) : null)
  }, [lookups.data.salesPersons, salesQuotation])

  const contactOptions = useMemo(
    () =>
      (bp?.contacts ?? [])
        .filter((c) => c.Active !== 'tNO' || c.InternalCode === salesQuotation?.ContactPersonCode)
        .map((c) => ({ value: String(c.InternalCode), label: c.Name, code: String(c.InternalCode) })),
    [bp?.contacts, salesQuotation]
  )

  const billToOptions = useMemo(
    () => (bp?.billTo ?? []).map((a) => ({ value: a.AddressName, label: a.AddressName, code: a.AddressName })),
    [bp?.billTo]
  )

  const docTypeOptions = useMemo(() => DOC_TYPE_OPTIONS.map((o) => ({ ...o })), [])

  const vatRates = useMemo(
    () => new Map(lookups.data.vatGroups.map((group) => [group.Code, getVatRate(group, docDate ?? new Date())])),
    [lookups.data.vatGroups, docDate]
  )

  //* one preview for the lines table and the totals, each line in the quotation's currency
  const totals = useMemo(
    () =>
      //* the watched rows are the form's input shape, the schema coerces them on save
      computeDocumentTotals((rows ?? []) as QuotationRow[], docType, Number(discountPercent), vatRates, {
        docCurrency: displayCurrency ?? '',
        rates: currencyRates.rates
      }),
    [rows, docType, discountPercent, vatRates, displayCurrency, currencyRates.rates]
  )
  //! sap needs a rate for the quotation's own currency too, even when no line is converted
  const missingRates = currencyRates.isLoading ? [] : [...new Set([...currencyRates.missing, ...totals.missingCurrencies])].toSorted()

  const handleSelectOwner = (employee: EmployeeRow) => {
    form.setValue('DocumentsOwner', employee.EmployeeID, { shouldDirty: true })
    form.setValue('OwnerName', [employee.LastName, employee.FirstName].filter(Boolean).join(', '), { shouldDirty: true })
    setIsOwnerPickerOpen(false)
  }

  const handleClearOwner = () => {
    form.setValue('DocumentsOwner', null, { shouldDirty: true })
    form.setValue('OwnerName', '', { shouldDirty: true })
  }

  const loadBp = async (nextCardCode: string) => {
    try {
      const response = await bpDefaultsAction.executeAsync({ cardCode: nextCardCode })
      const defaults = response?.data ?? null

      if (!defaults) toast.error('Could not load the business partner from SAP.')

      setBp(defaults)
      return defaults
    } catch (err: any) {
      logger.error(err, '[SALES_QUOTATION_FORM_LOAD_CUSTOMER_ERROR]:')
      toast.error('Could not load the business partner from SAP.')
      return null
    }
  }

  //* picking a bp fills what sap fills from it
  const handleSelectBp = async (row: { CardCode: string; CardName: string }) => {
    setIsBpPickerOpen(false)

    form.setValue('CardCode', row.CardCode, { shouldValidate: true, shouldDirty: true })
    form.setValue('CardName', row.CardName, { shouldDirty: true })

    const defaults = await loadBp(row.CardCode)
    if (!defaults) return

    const contact = defaults.contacts.find((c) => c.Name === defaults.ContactPerson)
    const billTo = defaults.billTo.find((a) => a.AddressName === defaults.BilltoDefault) ?? defaults.billTo[0]

    form.setValue('CardName', defaults.CardName, { shouldDirty: true })
    //* a bp with its own foreign currency starts on bp currency, everyone else on local
    const hasForeignCurrency = !!defaults.Currency && defaults.Currency !== ALL_CURRENCIES.Code && defaults.Currency !== localCurrency
    form.setValue('CurrencyType', hasForeignCurrency ? 'bp' : 'local', { shouldDirty: true })
    form.setValue('DocCurrency', hasForeignCurrency ? (defaults.Currency ?? '') : '', { shouldDirty: true })
    form.setValue('SalesPersonCode', defaults.SalesPersonCode ?? NO_SALES_EMPLOYEE_CODE, { shouldDirty: true })
    form.setValue('ContactPersonCode', contact?.InternalCode ?? null, { shouldDirty: true })
    form.setValue('PayToCode', billTo?.AddressName ?? '', { shouldDirty: true })
    form.setValue('Address', formatBpAddress(billTo), { shouldDirty: true })
  }

  const handleBillToChange = (addressName?: string) => {
    const address = bp?.billTo.find((a) => a.AddressName === addressName)
    form.setValue('Address', formatBpAddress(address), { shouldDirty: true })
  }

  //* switching type clears the lines, they have different fields
  const handleTypeChange = (nextType: string) => {
    if (nextType === docType) return

    const hasContent = (rows ?? []).some((row) =>
      row.kind === 'line' ? !!(row.ItemCode || row.ItemDescription || row.AccountCode) : !!row.LineText
    )

    if (hasContent) typeConfirm.open(nextType as SapDocType)
    else applyTypeChange(nextType as SapDocType)
  }

  const applyTypeChange = (nextType: SapDocType) => {
    form.setValue('DocType', nextType, { shouldDirty: true })
    form.setValue('rows', [newLineRow()], { shouldDirty: true })
    typeConfirm.close()
  }

  //* the code each choice saves, blank means local
  const resolveCurrency = (type: CurrencyType, bpCurrency?: string | null) => {
    if (type === 'system') return systemCurrency ?? ''
    if (type === 'bp') return bpCurrency && bpCurrency !== ALL_CURRENCIES.Code ? bpCurrency : ''
    return ''
  }

  const handleCurrencyTypeChange = (type?: string) => {
    if (!type) return
    form.setValue('DocCurrency', resolveCurrency(type as CurrencyType, bp?.Currency), { shouldDirty: true })
  }

  const handleSubmit = guardSubmit(async (formValues: SalesQuotationFormValues) => {
    const submitIntent = consumeIntent()

    //! sap refuses a line it cannot convert, so say which rate is missing before sending
    if (currencyRates.isLoading && lineCurrencies.some((code) => code !== displayCurrency)) {
      toast.error('Exchange rates are still loading. Please try again in a moment.')
      return
    }

    if (missingRates.length > 0) {
      toast.error(`Update the exchange rate for ${missingRates.join(', ')} on ${format(docDate ?? new Date(), 'yyyy-MM-dd')} in SAP.`) // prettier-ignore
      return
    }

    try {
      const response = await upsertSalesQuotationAction.executeAsync(formValues)
      const result = response?.data

      if (!result || result.error) {
        toast.error(result?.message ?? 'Something went wrong! Please try again later.')
        return
      }

      toast.success(result.message)

      const docEntry = result.data?.salesQuotation?.DocEntry

      if (docEntry) {
        router.refresh()

        //* save and new stays on a blank form, editing hands off to the add page
        if (submitIntent === 'save-new') {
          if (isCreate) {
            form.reset(getDefaultSalesQuotationValues(owner), { keepDirtyValues: false })
            setBp(null)
          } else router.push('/sales-quotations/add')

          return
        }

        await delay(1500)

        if (isCreate) router.push('/sales-quotations')
        else router.push(`/sales-quotations/${docEntry}`)
      }
    } catch (err: any) {
      logger.error(err, '[SALES_QUOTATION_FORM_HANDLE_SUBMIT_ERROR]:')
      toast.error('Something went wrong! Please try again later.')
    }
  })

  //* editing loads the bp once for its contacts, addresses and price list
  useEffect(() => {
    if (salesQuotation?.CardCode) loadBp(salesQuotation.CardCode)
  }, [salesQuotation?.CardCode])

  //* editing works out sap's choice from the saved code once the company currencies are known
  useEffect(() => {
    if (!salesQuotation || !lookups.isLoaded || isCurrencyTypeResolved.current) return
    isCurrencyTypeResolved.current = true

    const type = toCurrencyType(salesQuotation.DocCurrency, { localCurrency, systemCurrency })
    form.setValue('CurrencyType', type)
    if (type === 'local') form.setValue('DocCurrency', '')
  }, [salesQuotation, lookups.isLoaded])

  //* a lead's "create quotation" link passes its sap code, picked once the company currencies are known
  useEffect(() => {
    const prefillCardCode = searchParams.get('cardCode')
    if (!isCreate || !prefillCardCode || !lookups.isLoaded || isPrefillApplied.current) return
    isPrefillApplied.current = true

    handleSelectBp({ CardCode: prefillCardCode, CardName: searchParams.get('cardName') ?? '' })
  }, [isCreate, lookups.isLoaded])

  return (
    <FormProvider {...form}>
      <form className='flex h-full w-full flex-1 flex-col gap-5' onSubmit={form.handleSubmit(handleSubmit)}>
        <Header title={pageMetaData.title} description={pageMetaData.description} badge={<SapLiveBadge />}>
          <div className='ml-auto flex items-center gap-2'>
            <TooltipWrapper label='Back'>
              <Button type='button' variant='outline' onClick={() => router.push('/sales-quotations')}>
                <Icons.arrowLeft /> Back
              </Button>
            </TooltipWrapper>

            <CanView subject={PERMISSIONS_CODES.SALES_QUOTATIONS} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
              <TooltipWrapper label='Save & New'>
                {/* //* not a submit button, it would become the form's default and take over the enter key */}
                <LoadingButton
                  type='button'
                  variant='outline-primary'
                  isLoading={upsertSalesQuotationAction.isExecuting && intent === 'save-new'}
                  disabled={upsertSalesQuotationAction.isExecuting}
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
                isLoading={upsertSalesQuotationAction.isExecuting && intent === 'save'}
                disabled={upsertSalesQuotationAction.isExecuting}
                onClick={() => setIntent('save')}
              >
                <Icons.save /> Save
              </LoadingButton>
            </TooltipWrapper>

            {salesQuotation && (
              <DropdownMenu>
                <TooltipWrapper label='More Options'>
                  <DropdownMenuTrigger asChild>
                    <Button type='button' variant='ghost' size='icon-lg'>
                      <Icons.ellipsisVertical />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipWrapper>

                <DropdownMenuContent className='w-auto min-w-20' align='end'>
                  <CanView subject={PERMISSIONS_CODES.SALES_QUOTATIONS} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
                    <DropdownMenuItem onClick={() => router.push('/sales-quotations/add')}>
                      <Icons.plus /> Add
                    </DropdownMenuItem>
                  </CanView>

                  <CanView subject={PERMISSIONS_CODES.SALES_QUOTATIONS} action={PERMISSIONS_ALLOWED_ACTIONS.VIEW}>
                    <DropdownMenuItem onClick={() => router.push(`/sales-quotations/${salesQuotation.DocEntry}/view`)}>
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
                {/* //* general */}
                <Column>
                  <ReadOnlyFieldHeader title='General' description='Business partner and reference details of the quotation' />
                  <Separator className='mt-4' />
                </Column>

                <Column md={6} lg={3}>
                  <InputField
                    control={form.control}
                    name='CardCode'
                    label='Business Partner'
                    placeholder='Click to pick a business partner'
                    isRequired
                    isWithAddon
                    description={
                      [isCreate ? null : 'The business partner cannot change once created', bpStatus?.detail, bpStatus?.remarks]
                        .filter(Boolean)
                        .join('. ') || undefined
                    }
                    extendedProps={{
                      inputGroupInputProps: {
                        readOnly: true,
                        disabled: !isCreate,
                        className: 'cursor-pointer',
                        onClick: () => isCreate && setIsBpPickerOpen(true)
                      },
                      inputGroupAddonProps: {
                        align: 'inline-end',
                        children: bpStatus ? <BpStatusBadge status={bpStatus} /> : null
                      }
                    }}
                  />
                </Column>

                <Column md={6} lg={6}>
                  <InputField
                    control={form.control}
                    name='CardName'
                    label='Name'
                    description='Filled from the selected business partner'
                    extendedProps={{ inputProps: { readOnly: true, disabled: true } }}
                  />
                </Column>

                <Column md={6} lg={3}>
                  <ComboboxField
                    control={form.control}
                    type='Basic'
                    key={`contact-${isBpLoading}`}
                    name='ContactPersonCode'
                    label='Contact Person'
                    data={contactOptions}
                    isLoading={isBpLoading}
                    description={cardCode ? undefined : 'Pick a business partner first'}
                  />
                </Column>

                <Column md={6} lg={3}>
                  <InputField control={form.control} name='NumAtCard' label='Customer Ref. No.' />
                </Column>

                <Column md={6} lg={3}>
                  <ComboboxField
                    control={form.control}
                    type='Basic'
                    key={`currency-type-${lookups.isLoaded}`}
                    name='CurrencyType'
                    label='Currency'
                    data={currencyTypeOptions}
                    isLoading={!lookups.isLoaded}
                    isRequired
                    description={currencyDescription}
                    callback={(args) => handleCurrencyTypeChange(args?.item?.value)}
                  />
                </Column>

                {/* //* sap asks for the code only when the bp takes any currency */}
                {currencyType === 'bp' && isAnyBpCurrency && (
                  <Column md={6} lg={3}>
                    <ComboboxField
                      control={form.control}
                      type='Basic'
                      key={`bp-currency-${lookups.isLoaded}`}
                      name='DocCurrency'
                      label='BP Currency'
                      placeholder='Select a currency'
                      data={bpCurrencyOptions}
                      isLoading={!lookups.isLoaded}
                      isRequired
                      description='The business partner takes any currency'
                    />
                  </Column>
                )}

                {/* //* document */}
                <Column>
                  <Separator className='mt-3 mb-4' />
                  <ReadOnlyFieldHeader title='Document' description='Numbering, status and dates' />
                </Column>

                <Column md={6} lg={3}>
                  <ReadOnlyField
                    title='No.'
                    value={
                      salesQuotation ? (
                        formatDocNo(seriesName, salesQuotation.DocNum)
                      ) : (
                        <span className='text-muted-foreground'>Assigned by SAP on save</span>
                      )
                    }
                  />
                </Column>

                <Column md={6} lg={3}>
                  <ReadOnlyField title='Status' value={<DocumentStatusBadge status={status} />} />
                </Column>

                <Column lg={6} className='max-lg:hidden'>
                  {null}
                </Column>

                <Column md={6} lg={3}>
                  <DatePickerField control={form.control} name='DocDate' label='Posting Date' isRequired />
                </Column>

                <Column md={6} lg={3}>
                  <DatePickerField control={form.control} name='DocDueDate' label='Valid Until' isRequired />
                </Column>

                <Column md={6} lg={3}>
                  <DatePickerField control={form.control} name='TaxDate' label='Document Date' isRequired />
                </Column>

                {/* //* sales */}
                <Column>
                  <Separator className='mt-3 mb-4' />
                  <ReadOnlyFieldHeader title='Sales' description='Who handles this quotation' />
                </Column>

                <Column md={6} lg={3}>
                  <ComboboxField
                    control={form.control}
                    type='Basic'
                    key={`sales-person-${lookups.isLoaded}`}
                    name='SalesPersonCode'
                    label='Sales Employee'
                    data={salesPersonOptions}
                    isLoading={!lookups.isLoaded}
                  />
                </Column>

                <Column md={6} lg={3}>
                  <div className='flex items-end gap-2'>
                    <div className='flex-1'>
                      <InputField
                        control={form.control}
                        name='OwnerName'
                        label='Owner'
                        placeholder={isAdmin ? 'Click to pick an employee' : 'None'}
                        description={ownerDescription}
                        extendedProps={{
                          inputProps: {
                            readOnly: true,
                            disabled: !isAdmin,
                            className: 'cursor-pointer',
                            onClick: () => isAdmin && setIsOwnerPickerOpen(true)
                          }
                        }}
                      />
                    </div>
                    {isAdmin && ownerName && (
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon'
                        className='mt-6 self-start'
                        onClick={handleClearOwner}
                        aria-label='Clear owner'
                      >
                        <Icons.x />
                      </Button>
                    )}
                  </div>
                </Column>

                <Column md={12} lg={6}>
                  <TextareaField control={form.control} name='Comments' label='Remarks' />
                </Column>

                {/* //* logistics */}
                <Column>
                  <Separator className='mt-3 mb-4' />
                  <ReadOnlyFieldHeader title='Logistics' description='Billing address of the business partner' />
                </Column>

                <Column md={6} lg={3}>
                  <ComboboxField
                    control={form.control}
                    type='Basic'
                    key={`bill-to-${isBpLoading}`}
                    name='PayToCode'
                    label='Bill To'
                    data={billToOptions}
                    isLoading={isBpLoading}
                    description={cardCode ? 'Bill-to addresses of the business partner' : 'Pick a business partner first'}
                    callback={(args) => handleBillToChange(args?.item?.value)}
                  />
                </Column>

                <Column md={12} lg={9}>
                  <ReadOnlyField title='Address' value={<span className='py-2 whitespace-pre-line'>{form.watch('Address') || ' '}</span>} />
                </Column>

                {/* //* terms and conditions */}
                <Column>
                  <Separator className='mt-3 mb-4' />
                  <ReadOnlyFieldHeader title='Terms and Conditions' description='Terms printed on the quotation' />
                </Column>

                <Column>
                  <TextareaField control={form.control} name='U_TC_Payment' label='Payment' isAutoGrow />
                </Column>

                <Column>
                  <TextareaField control={form.control} name='U_TC_Delivery' label='Delivery' isAutoGrow />
                </Column>

                <Column>
                  <TextareaField control={form.control} name='U_TC_Validity' label='Validity' isAutoGrow />
                </Column>

                <Column>
                  <TextareaField control={form.control} name='U_TC_ImplemService' label='Implementation' isAutoGrow />
                </Column>

                <Column>
                  <TextareaField control={form.control} name='U_TC_Remarks' label='Remarks' isAutoGrow />
                </Column>

                <Column>
                  <TextareaField control={form.control} name='U_TC_Assumptions' label='Assumptions' isAutoGrow />
                </Column>

                {/* //* contents */}
                <Column>
                  <Separator className='mt-3 mb-4' />
                  <ReadOnlyFieldHeader
                    title='Contents'
                    description='Lines of the quotation'
                    actions={
                      <div className='flex items-center gap-2'>
                        <span className='text-muted-foreground text-xs'>Item/Service Type</span>
                        <Tabs value={docType} onValueChange={handleTypeChange}>
                          <TabsList>
                            {docTypeOptions.map((option) => (
                              <TabsTrigger key={option.value} value={option.value} disabled={!isCreate}>
                                {option.label}
                              </TabsTrigger>
                            ))}
                          </TabsList>
                        </Tabs>
                      </div>
                    }
                  />
                </Column>

                <Column className='min-w-0'>
                  <DocumentLinesTable
                    docType={docType}
                    cardCode={cardCode}
                    docDate={docDate ?? null}
                    docCurrency={displayCurrency ?? ''}
                    lineTotals={totals.lineTotals}
                    vatGroups={lookups.data.vatGroups}
                    isLookupsLoading={!lookups.isLoaded}
                  />
                </Column>

                <Column className='flex justify-end'>
                  <DocumentTotals
                    totals={totals}
                    currency={displayCurrency}
                    docDate={docDate ?? null}
                    isRatesLoading={currencyRates.isLoading}
                    missingCurrencies={missingRates}
                  />
                </Column>
              </Row>
            </FieldGroup>
          </ScrollArea>
        </ContentWrapper>

        <SalesBpPickerModal
          isOpen={isBpPickerOpen}
          selectedCode={cardCode || null}
          onSelect={handleSelectBp}
          onClose={() => setIsBpPickerOpen(false)}
          day={bpDay}
        />

        {isAdmin && (
          <EmployeePickerModal
            isOpen={isOwnerPickerOpen}
            dbCode={database.dbCode}
            dbName={database.name}
            selectedEmployeeCode={null}
            onSelect={handleSelectOwner}
            onClose={() => setIsOwnerPickerOpen(false)}
          />
        )}

        <AlertModal
          isOpen={typeConfirm.isOpen}
          title='Change Item/Service Type?'
          description='The lines have different fields for each type, so changing it clears every line. This cannot be undone.'
          onConfirm={() => typeConfirm.target && applyTypeChange(typeConfirm.target)}
          onConfirmText='Change and Clear'
          onCancel={typeConfirm.close}
        />
      </form>
    </FormProvider>
  )
}
