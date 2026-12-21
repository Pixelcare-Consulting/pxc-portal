'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { format } from 'date-fns'
import { useAction } from 'next-safe-action/hooks'
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form'
import { DragDropProvider } from '@dnd-kit/react'
import { isSortable, useSortable } from '@dnd-kit/react/sortable'
import { toast } from 'sonner'

import { getItemDefaultsClient } from '@/actions/item'
import { SapDocType, SapVatGroup } from '@/types/sap'
import {
  DocumentLineRow,
  DocumentRow,
  NEW_LINE_LINKS,
  formatAmount,
  getLineCurrency,
  newLineRow,
  newRowKey,
  newTextRow
} from '@/lib/sales-document'
import { withCurrentOption } from '@/lib/form'
import { logger } from '@/lib/logger'
import { cn } from '@/lib/utils'
import InputField from '@/components/forms/input-field'
import TextareaField from '@/components/forms/textarea-field'
import { ComboboxField } from '@/components/forms/combobox-field'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { Icons } from '@/components/icons'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { GLAccountPickerModal, ItemPickerModal } from '@/components/picker-modals'

//* shared by sales quotations and sales orders, the fields of either form this table reads and writes
export type SalesDocumentFormBase = {
  DocType: SapDocType
  CardCode: string
  DocCurrency: string
  DocDate: Date | null
  DiscountPercent: number
  rows: DocumentRow[]
}

type DocumentLinesTableProps = {
  docType: SapDocType
  cardCode: string
  docDate: Date | null
  docCurrency: string //* the document's currency, a line without its own follows it
  lineTotals: (number | null)[] //* by row index, in the document's currency, null when a rate is missing
  vatGroups: SapVatGroup[]
  isLookupsLoading: boolean
  baseDocNos?: Record<number, string> //* the no. of each base document by doc entry, for the From tag
  isDeliveryLocked?: boolean //* sales orders only, locks delivered rows like sap
}

//* wait this long after the last quantity, customer or date change before asking sap again
const REPRICE_DELAY = 400

//* what a line was last priced for, a change means sap is asked again
const toPriceKey = (row: DocumentLineRow, cardCode: string, day: string) => `${row.ItemCode}|${row.Quantity}|${cardCode}|${day}`

type FieldOption = { value: string; label: string; code: string; isActive?: boolean }

//* rows per page choices, the first is the default
const LINES_PAGE_SIZES = [10, 20, 50]

const NUMBER_INPUT = { type: 'number', step: '0.01', min: 0, className: 'text-right tabular-nums' }

export default function DocumentLinesTable({
  docType,
  cardCode,
  docDate,
  docCurrency,
  lineTotals,
  vatGroups,
  isLookupsLoading,
  baseDocNos,
  isDeliveryLocked = false
}: DocumentLinesTableProps) {
  const form = useFormContext<SalesDocumentFormBase>()

  const rows = useFieldArray({ control: form.control, name: 'rows', keyName: 'fieldId' })
  const watchedRows = useWatch({ control: form.control, name: 'rows' }) ?? []

  const isService = docType === 'dDocument_Service'
  const lineCount = watchedRows.filter((row) => row.kind === 'line').length

  const itemDefaultsAction = useAction(getItemDefaultsClient)

  //* which row's picker is open, item on item lines, g/l account on service lines
  const [itemPickerIndex, setItemPickerIndex] = useState<number | null>(null)
  const [glPickerIndex, setGlPickerIndex] = useState<number | null>(null)

  //* only active output tax codes, sap rejects an inactive one on a new or changed line
  const activeVatOptions = useMemo(
    () =>
      vatGroups
        .filter((v) => v.Inactive !== 'tYES')
        .map((v): FieldOption => ({ value: v.Code, label: `${v.Code} - ${v.Name}`, code: v.Code })),
    [vatGroups]
  )

  //* the inactive code each saved line already has, by line number
  const savedRows = form.formState.defaultValues?.rows
  const savedInactiveVat = useMemo(() => {
    const inactive = new Set(vatGroups.filter((v) => v.Inactive === 'tYES').map((v) => v.Code))
    const saved = new Map<number, string>()

    for (const row of savedRows ?? []) {
      if (row?.kind === 'line' && row.LineNum !== null && row.LineNum !== undefined && row.VatGroup && inactive.has(row.VatGroup)) {
        saved.set(row.LineNum, row.VatGroup)
      }
    }

    return saved
  }, [vatGroups, savedRows])

  //* a saved line keeps its own inactive code, no other line can pick it
  const getVatOptions = (row: DocumentRow | undefined) => {
    const code = row?.kind === 'line' && row.LineNum !== null ? savedInactiveVat.get(row.LineNum) : undefined
    if (!code) return activeVatOptions

    const group = vatGroups.find((v) => v.Code === code)
    return withCurrentOption(activeVatOptions, {
      value: code,
      label: group ? `${group.Code} - ${group.Name}` : code,
      code,
      isActive: false
    })
  }

  //* lines are paged, the row indexes below stay global
  const [pageSize, setPageSize] = useState(LINES_PAGE_SIZES[0])
  const [pageIndex, setPageIndex] = useState(0)

  const pageCount = Math.max(1, Math.ceil(rows.fields.length / pageSize))
  const currentPage = Math.min(pageIndex, pageCount - 1)
  const pageStart = currentPage * pageSize
  const pageFields = rows.fields.slice(pageStart, pageStart + pageSize)

  const goToRow = (index: number) => setPageIndex(Math.floor(index / pageSize))

  //* a failed save opens the page of the first bad row
  const submitCount = form.formState.submitCount
  useEffect(() => {
    const rowErrors = form.formState.errors.rows
    if (!Array.isArray(rowErrors)) return

    const firstBad = rowErrors.findIndex(Boolean)
    if (firstBad !== -1) goToRow(firstBad)
  }, [submitCount])

  //* drag stays inside one page, so the page offset turns local indexes back into global ones
  const handleDragEnd = (event: Parameters<NonNullable<React.ComponentProps<typeof DragDropProvider>['onDragEnd']>>[0]) => {
    if (event.canceled) return

    const { source } = event.operation
    if (!isSortable(source)) return

    if (source.initialIndex !== source.index) rows.move(pageStart + source.initialIndex, pageStart + source.index)
  }

  const insertRow = (index: number, row: DocumentRow) => {
    rows.insert(index, row)
    goToRow(index)
  }

  const appendRow = (row: DocumentRow) => {
    rows.append(row)
    goToRow(rows.fields.length)
  }

  //* another item or account drops the line's base link, same as sap
  const clearBase = (index: number) => {
    form.setValue(`rows.${index}.BaseType`, null)
    form.setValue(`rows.${index}.BaseEntry`, null)
    form.setValue(`rows.${index}.BaseLine`, null)
  }

  const handleSelectAccount = (account: { Code: string; Name: string }) => {
    if (glPickerIndex !== null) {
      if (form.getValues(`rows.${glPickerIndex}.AccountCode`) !== account.Code) clearBase(glPickerIndex)
      form.setValue(`rows.${glPickerIndex}.AccountCode`, account.Code, { shouldValidate: true, shouldDirty: true })
    }
    setGlPickerIndex(null)
  }

  const day = docDate ? format(docDate, 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd')

  //* the price key each line was last priced with, keyed by row key so reordering keeps it
  const pricedFor = useRef(new Map<string, string>())

  //* sap's price, its currency and discount, no currency means sap has no price so the line follows the document
  const applyPrice = (index: number, price: { UnitPrice: number; Currency: string | null; DiscountPercent: number }) => {
    form.setValue(`rows.${index}.UnitPrice`, price.UnitPrice ?? 0, { shouldDirty: true })
    form.setValue(`rows.${index}.Currency`, price.Currency ?? '', { shouldDirty: true })
    form.setValue(`rows.${index}.DiscountPercent`, price.DiscountPercent ?? 0, { shouldDirty: true })
    form.setValue(`rows.${index}.isPriceTyped`, false)
  }

  //* typing a price or discount keeps it, sap's pricing never overwrites it again
  const markPriceTyped = (index: number) => form.setValue(`rows.${index}.isPriceTyped`, true)

  //* lines still on sap's price follow quantity, customer and date changes, like the sap client
  const repriceKey = cardCode
    ? watchedRows
        .flatMap((row) =>
          row.kind === 'line' && !row.isPriceTyped && row.ItemCode ? [`${row.key}=${toPriceKey(row, cardCode, day)}`] : []
        )
        .join(',')
    : ''

  useEffect(() => {
    if (!repriceKey || isService) return

    const timer = setTimeout(() => {
      const stale = (form.getValues('rows') ?? []).flatMap((row) =>
        row.kind === 'line' && !row.isPriceTyped && row.ItemCode && pricedFor.current.get(row.key) !== toPriceKey(row, cardCode, day)
          ? [row]
          : []
      )

      stale.forEach(async (asked) => {
        const askedKey = toPriceKey(asked, cardCode, day)
        pricedFor.current.set(asked.key, askedKey)

        try {
          const response = await getItemDefaultsClient({ itemCode: asked.ItemCode, cardCode, quantity: asked.Quantity, date: day })
          const defaults = response?.data
          if (!defaults) return

          //! the row may have moved, changed or been typed over while sap answered
          const index = (form.getValues('rows') ?? []).findIndex((row) => row.key === asked.key)
          const current = index < 0 ? undefined : (form.getValues(`rows.${index}`) as DocumentLineRow)
          if (!current || current.isPriceTyped || toPriceKey(current, cardCode, day) !== askedKey) return

          applyPrice(index, defaults)
        } catch (err: any) {
          logger.error(err, '[DOCUMENT_LINES_REPRICE_ERROR]:')
        }
      })
    }, REPRICE_DELAY)

    return () => clearTimeout(timer)
  }, [repriceKey])

  const handleSelectItem = async (itemCode: string, itemName: string) => {
    const index = itemPickerIndex
    setItemPickerIndex(null)

    if (index === null) return

    if (form.getValues(`rows.${index}.ItemCode`) !== itemCode) clearBase(index)
    form.setValue(`rows.${index}.ItemCode`, itemCode, { shouldValidate: true, shouldDirty: true })
    form.setValue(`rows.${index}.ItemDescription`, itemName, { shouldDirty: true })

    //* a picked item is sap's price again, and marked as priced so the repricing below does not ask twice
    form.setValue(`rows.${index}.isPriceTyped`, false)
    const asked = form.getValues(`rows.${index}`) as DocumentLineRow
    const askedKey = toPriceKey(asked, cardCode, day)
    pricedFor.current.set(asked.key, askedKey)

    try {
      const response = await itemDefaultsAction.executeAsync({ itemCode, cardCode: cardCode || null, quantity: asked.Quantity, date: day })
      const defaults = response?.data

      if (!defaults) {
        toast.error('Could not load the item price and tax code from SAP.')
        return
      }

      //! the row may have moved or changed while sap answered
      const currentIndex = (form.getValues('rows') ?? []).findIndex((row) => row.key === asked.key)
      const current = currentIndex < 0 ? undefined : (form.getValues(`rows.${currentIndex}`) as DocumentLineRow)
      if (!current || current.ItemCode !== itemCode) return

      form.setValue(`rows.${currentIndex}.ItemDescription`, defaults.ItemName, { shouldDirty: true })
      //* an item's inactive default tax code is left out, sap would reject it
      const isVatActive = activeVatOptions.some((option) => option.value === defaults.SalesVATGroup)
      if (defaults.SalesVATGroup && isVatActive)
        form.setValue(`rows.${currentIndex}.VatGroup`, defaults.SalesVATGroup, { shouldDirty: true })
      if (!current.isPriceTyped && toPriceKey(current, cardCode, day) === askedKey) applyPrice(currentIndex, defaults)
    } catch (err: any) {
      logger.error(err, '[DOCUMENT_LINES_SELECT_ITEM_ERROR]:')
      toast.error('Could not load the item price and tax code from SAP.')
    }
  }

  const duplicateRow = (index: number) => {
    const row = form.getValues(`rows.${index}`)
    if (row.kind !== 'line') return insertRow(index + 1, { ...row, key: newRowKey() })

    //* the copy is a new line with no base or delivery, so an inactive tax code is not copied either
    const isVatActive = activeVatOptions.some((option) => option.value === row.VatGroup)
    insertRow(index + 1, { ...row, ...NEW_LINE_LINKS, key: newRowKey(), VatGroup: isVatActive ? row.VatGroup : '' })
  }

  const rowsError = form.formState.errors.rows?.message ?? form.formState.errors.rows?.root?.message

  //* columns between the row number and the actions, a text row spans them
  const spanCols = isService ? 4 : 7

  return (
    <div className='flex flex-col gap-2'>
      {/* //* hint on the left, add buttons on the right */}
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <span className='text-muted-foreground text-xs'>
          Drag the handle to reorder within a page. Use the row menu to insert, duplicate or remove.
        </span>

        <div className='ml-auto flex gap-2'>
          <Button type='button' size='sm' onClick={() => appendRow(newLineRow())}>
            <Icons.plus /> Add Line
          </Button>
          {/* //* sap only shows text lines on item documents */}
          {!isService && (
            <Button type='button' variant='outline' size='sm' onClick={() => appendRow(newTextRow())}>
              <Icons.plus /> Add Text Line
            </Button>
          )}
        </div>
      </div>

      {rowsError && <FieldError className='px-1' errors={[{ message: String(rowsError) }]} />}

      {/* //* wide rows scroll sideways and tall content scrolls down, same as the data tables */}
      <div className='min-w-0 rounded-md border'>
        <ScrollArea viewPortClassName='max-h-[60vh]' type='auto'>
          <Table>
            <TableHeader className='bg-background sticky top-0 z-10'>
              <TableRow>
                <TableHead className='w-8' />
                <TableHead className='w-8'>#</TableHead>
                {!isService && <TableHead className='min-w-44'>Item No.</TableHead>}
                <TableHead className='min-w-56'>Description</TableHead>
                {isService && <TableHead className='min-w-56'>G/L Account</TableHead>}
                {!isService && <TableHead className='min-w-24 text-right'>Quantity</TableHead>}
                {!isService && <TableHead className='min-w-32 text-right'>Unit Price</TableHead>}
                {!isService && <TableHead className='min-w-24 text-right'>Discount %</TableHead>}
                <TableHead className='min-w-44'>Tax Code</TableHead>
                <TableHead className='min-w-36 text-right'>Total Amount</TableHead>
                <TableHead className='w-12' />
              </TableRow>
            </TableHeader>

            <DragDropProvider onDragEnd={handleDragEnd}>
              <TableBody>
                {pageFields.map((field, localIndex) => {
                  const index = pageStart + localIndex
                  const row = watchedRows[index] as DocumentRow | undefined
                  const line = row?.kind === 'line' ? row : undefined

                  //* a delivered row is read only, a partly delivered one keeps its item and at least the delivered quantity
                  const isClosedRow = isDeliveryLocked && !!line?.isClosed
                  const deliveredQty = isDeliveryLocked ? (line?.DeliveredQuantity ?? 0) : 0
                  const isPartlyDelivered = !isClosedRow && deliveredQty > 0

                  //! sap rejects a new price, discount or tax code on a partly delivered item line (ODBC -1029)
                  const isPriceLocked = isClosedRow || (isPartlyDelivered && !isService)

                  return (
                    <SortableRow key={field.fieldId} id={field.fieldId} index={localIndex} isDisabled={isClosedRow}>
                      {(handleRef) => {
                        const kind = row?.kind ?? field.kind
                        const number = index + 1

                        const menu = (
                          <RowMenu
                            canRemove={(kind === 'text' || lineCount > 1) && !isClosedRow && !isPartlyDelivered}
                            onInsertLine={() => insertRow(index + 1, newLineRow())}
                            onInsertText={isService ? undefined : () => insertRow(index + 1, newTextRow())}
                            onDuplicate={() => duplicateRow(index)}
                            onRemove={() => rows.remove(index)}
                          />
                        )

                        const grip = (
                          <TableCell className='w-8 px-1 align-top'>
                            <Button
                              ref={handleRef}
                              type='button'
                              variant='ghost'
                              size='icon-sm'
                              className='cursor-grab'
                              disabled={isClosedRow}
                              aria-label='Drag to reorder'
                            >
                              <Icons.gripVertical className='text-muted-foreground size-4' />
                            </Button>
                          </TableCell>
                        )

                        const rowNumber = (
                          <TableCell className='text-muted-foreground w-8 pt-3 align-top text-xs'>
                            <div className='flex flex-col items-center gap-1'>
                              {number}
                              {(isClosedRow || isPartlyDelivered) && (
                                <TooltipWrapper
                                  label={isClosedRow ? 'Delivered, cannot be changed' : `Partly delivered, ${deliveredQty} delivered`}
                                >
                                  <Icons.lock className='size-3' />
                                </TooltipWrapper>
                              )}
                            </div>
                          </TableCell>
                        )

                        if (kind === 'text') {
                          return (
                            <>
                              {grip}
                              {rowNumber}
                              <TableCell colSpan={spanCols} className='align-top'>
                                <div className='flex items-start gap-2'>
                                  <Badge variant='outline' className='mt-2 shrink-0'>
                                    TEXT
                                  </Badge>
                                  <div className='flex-1'>
                                    {/* //* grows with the text so a long note wraps instead of scrolling */}
                                    <TextareaField
                                      control={form.control}
                                      name={`rows.${index}.LineText`}
                                      placeholder='Free text'
                                      isHideLabel
                                      isAutoGrow
                                      extendedProps={{ textareaProps: { rows: 1, className: 'min-h-9' } }}
                                    />
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell className='w-12 align-top'>{menu}</TableCell>
                            </>
                          )
                        }

                        const lineTotal = lineTotals[index] ?? null
                        const lineCurrency = line ? getLineCurrency(line, docCurrency) : docCurrency
                        const baseDocNo = line?.BaseEntry ? baseDocNos?.[line.BaseEntry] : undefined

                        return (
                          <>
                            {grip}
                            {rowNumber}

                            {!isService && (
                              <TableCell className='align-top'>
                                <PickerInput
                                  name={`rows.${index}.ItemCode`}
                                  placeholder='Click to pick an item'
                                  isDisabled={isClosedRow || isPartlyDelivered}
                                  onPick={() => setItemPickerIndex(index)}
                                />
                              </TableCell>
                            )}

                            <TableCell className='align-top'>
                              <div className='flex flex-col gap-1'>
                                <TextareaField
                                  control={form.control}
                                  name={`rows.${index}.ItemDescription`}
                                  isHideLabel
                                  isAutoGrow
                                  extendedProps={{ textareaProps: { rows: 1, className: 'min-h-9', disabled: isClosedRow } }}
                                />
                                {baseDocNo && <span className='text-muted-foreground text-xs'>From {baseDocNo}</span>}
                              </div>
                            </TableCell>

                            {isService && (
                              <TableCell className='align-top'>
                                <PickerInput
                                  name={`rows.${index}.AccountCode`}
                                  placeholder='Click to pick a G/L account'
                                  isDisabled={isClosedRow || isPartlyDelivered}
                                  onPick={() => setGlPickerIndex(index)}
                                />
                              </TableCell>
                            )}

                            {!isService && (
                              <>
                                <TableCell className='align-top'>
                                  <InputField
                                    control={form.control}
                                    name={`rows.${index}.Quantity`}
                                    isHideLabel
                                    extendedProps={{ inputProps: { ...NUMBER_INPUT, min: deliveredQty, disabled: isClosedRow } }}
                                  />
                                </TableCell>
                                <TableCell className='align-top'>
                                  <InputField
                                    control={form.control}
                                    name={`rows.${index}.UnitPrice`}
                                    isHideLabel
                                    isWithAddon={!!lineCurrency}
                                    extendedProps={{
                                      inputProps: { ...NUMBER_INPUT, disabled: isPriceLocked, onInput: () => markPriceTyped(index) },
                                      inputGroupInputProps: {
                                        ...NUMBER_INPUT,
                                        disabled: isPriceLocked,
                                        onInput: () => markPriceTyped(index)
                                      },
                                      inputGroupAddonProps: { children: <span className='text-muted-foreground'>{lineCurrency}</span> }
                                    }}
                                  />
                                </TableCell>
                                <TableCell className='align-top'>
                                  <InputField
                                    control={form.control}
                                    name={`rows.${index}.DiscountPercent`}
                                    isHideLabel
                                    extendedProps={{
                                      inputProps: {
                                        ...NUMBER_INPUT,
                                        max: 100,
                                        disabled: isPriceLocked,
                                        onInput: () => markPriceTyped(index)
                                      }
                                    }}
                                  />
                                </TableCell>
                              </>
                            )}

                            <TableCell className='align-top'>
                              <ComboboxField
                                control={form.control}
                                type='Basic'
                                key={`vat-${isLookupsLoading}`}
                                name={`rows.${index}.VatGroup`}
                                label='Tax Code'
                                data={getVatOptions(row)}
                                isLoading={isLookupsLoading}
                                isHideLabel
                                extendedProps={{ comboboxInputProps: { disabled: isPriceLocked } }}
                              />
                            </TableCell>

                            <TableCell className='align-top'>
                              {isService ? (
                                <InputField
                                  control={form.control}
                                  name={`rows.${index}.LineTotal`}
                                  isHideLabel
                                  extendedProps={{ inputProps: { ...NUMBER_INPUT, disabled: isClosedRow } }}
                                />
                              ) : (
                                //* in the document's currency, like sap's total (doc)
                                <div
                                  className={cn(
                                    'bg-muted flex h-9 items-center justify-end rounded-md px-3 text-sm tabular-nums',
                                    lineTotal === null && 'text-destructive text-xs'
                                  )}
                                >
                                  {lineTotal === null ? 'No exchange rate' : formatAmount(lineTotal)}
                                </div>
                              )}
                            </TableCell>

                            <TableCell className='w-12 align-top'>{menu}</TableCell>
                          </>
                        )
                      }}
                    </SortableRow>
                  )
                })}
              </TableBody>
            </DragDropProvider>
          </Table>
        </ScrollArea>
      </div>

      {/* //* same layout as the data table paging, stacked and centered on small screens */}
      <div className='flex w-full flex-col-reverse items-center justify-between gap-4 md:flex-row md:gap-8'>
        <div className='flex items-center gap-2'>
          <span className='text-muted-foreground text-xs'>Rows per page</span>
          <Select
            value={String(pageSize)}
            onValueChange={(value) => {
              setPageSize(Number(value))
              setPageIndex(0)
            }}
          >
            <SelectTrigger size='sm' className='w-18'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LINES_PAGE_SIZES.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className='flex flex-col-reverse items-center gap-4 md:flex-row md:gap-6'>
          <span className='text-muted-foreground text-xs'>
            {rows.fields.length > 0
              ? `Rows ${pageStart + 1}-${Math.min(pageStart + pageSize, rows.fields.length)} of ${rows.fields.length}`
              : 'No rows'}
          </span>

          <div className='flex items-center gap-1'>
            <Button
              type='button'
              variant='outline'
              size='icon-sm'
              disabled={currentPage === 0}
              onClick={() => setPageIndex(currentPage - 1)}
              aria-label='Previous page'
            >
              <Icons.left />
            </Button>
            <span className='text-muted-foreground px-1 text-xs'>
              Page {currentPage + 1} of {pageCount}
            </span>
            <Button
              type='button'
              variant='outline'
              size='icon-sm'
              disabled={currentPage >= pageCount - 1}
              onClick={() => setPageIndex(currentPage + 1)}
              aria-label='Next page'
            >
              <Icons.right />
            </Button>
          </div>
        </div>
      </div>

      <ItemPickerModal
        isOpen={itemPickerIndex !== null}
        selectedCode={itemPickerIndex !== null ? (form.getValues(`rows.${itemPickerIndex}.ItemCode` as any) ?? null) : null}
        onSelect={(item) => handleSelectItem(item.ItemCode, item.ItemName)}
        onClose={() => setItemPickerIndex(null)}
      />

      <GLAccountPickerModal
        isOpen={glPickerIndex !== null}
        selectedCode={glPickerIndex !== null ? (form.getValues(`rows.${glPickerIndex}.AccountCode` as any) ?? null) : null}
        onSelect={handleSelectAccount}
        onClose={() => setGlPickerIndex(null)}
      />
    </div>
  )
}

type PickerInputProps = {
  name: `rows.${number}.ItemCode` | `rows.${number}.AccountCode`
  placeholder: string
  isDisabled?: boolean
  onPick: () => void
}

//* a read only code, clicking it opens its picker
function PickerInput({ name, placeholder, isDisabled, onPick }: PickerInputProps) {
  const form = useFormContext<SalesDocumentFormBase>()

  return (
    <InputField
      control={form.control}
      name={name}
      placeholder={placeholder}
      isHideLabel
      extendedProps={{ inputProps: { readOnly: true, disabled: isDisabled, onClick: onPick, className: 'cursor-pointer' } }}
    />
  )
}

type SortableRowProps = {
  id: string
  index: number
  isDisabled?: boolean
  children: (handleRef: (element: Element | null) => void) => React.ReactNode
}

//* only the grip starts a drag, so the inputs stay clickable
function SortableRow({ id, index, isDisabled, children }: SortableRowProps) {
  const { ref, handleRef, isDragging } = useSortable({ id, index, disabled: isDisabled })

  return (
    <TableRow ref={ref} className={cn(isDragging && 'bg-muted/60 opacity-80')}>
      {children(handleRef)}
    </TableRow>
  )
}

type RowMenuProps = {
  canRemove: boolean
  onInsertLine: () => void
  onInsertText?: () => void //* left out where text rows are not allowed
  onDuplicate: () => void
  onRemove: () => void
}

function RowMenu({ canRemove, onInsertLine, onInsertText, onDuplicate, onRemove }: RowMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type='button' variant='ghost' size='icon-sm' aria-label='Row options'>
          <Icons.ellipsisHorizontal />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align='end' className='min-w-44'>
        <DropdownMenuItem onClick={onInsertLine}>
          <Icons.plus /> Insert Line Below
        </DropdownMenuItem>
        {onInsertText && (
          <DropdownMenuItem onClick={onInsertText}>
            <Icons.fileText /> Insert Text Below
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={onDuplicate}>
          <Icons.copy /> Duplicate
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant='destructive' disabled={!canRemove} onClick={onRemove}>
          <Icons.trash /> Remove
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
