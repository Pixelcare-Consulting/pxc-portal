'use client'

import { useEffect, useMemo, useState } from 'react'
import { useAction } from 'next-safe-action/hooks'
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form'
import { DragDropProvider } from '@dnd-kit/react'
import { isSortable, useSortable } from '@dnd-kit/react/sortable'
import { toast } from 'sonner'

import { getItemDefaultsClient } from '@/actions/sales-quotation'
import { QuotationLineRow, QuotationRow, SalesQuotationForm } from '@/schema/sales-quotation'
import { SapDocType, SapVatGroup } from '@/types/sap'
import { computeLineTotal, formatAmount, newLineRow, newTextRow } from '@/lib/sales-quotation'
import { withCurrentOption } from '@/lib/form'
import { logger } from '@/lib/logger'
import { cn } from '@/lib/utils'
import InputField from '@/components/forms/input-field'
import TextareaField from '@/components/forms/textarea-field'
import { ComboboxField } from '@/components/forms/combobox-field'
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
import { GLAccountPickerModal, ItemPickerModal } from './picker-modals'

type QuotationLinesTableProps = {
  docType: SapDocType
  priceList: number | null
  vatGroups: SapVatGroup[]
  isLookupsLoading: boolean
}

type FieldOption = { value: string; label: string; code: string; isActive?: boolean }

//* rows per page choices, the first is the default
const LINES_PAGE_SIZES = [10, 20, 50]

const NUMBER_INPUT = { type: 'number', step: '0.01', min: 0, className: 'text-right tabular-nums' }

export default function QuotationLinesTable({ docType, priceList, vatGroups, isLookupsLoading }: QuotationLinesTableProps) {
  const form = useFormContext<SalesQuotationForm>()

  const rows = useFieldArray({ control: form.control, name: 'rows', keyName: 'fieldId' })
  const watchedRows = useWatch({ control: form.control, name: 'rows' }) ?? []

  const isService = docType === 'dDocument_Service'
  const lineCount = watchedRows.filter((row) => row.kind === 'line').length

  const itemDefaultsAction = useAction(getItemDefaultsClient)

  //* which row's picker is open, item on item lines, g/l account on service lines
  const [itemPickerIndex, setItemPickerIndex] = useState<number | null>(null)
  const [glPickerIndex, setGlPickerIndex] = useState<number | null>(null)

  //* the picker lists active output tax codes, a row already on an inactive one keeps it
  const vatOptions = useMemo(() => {
    const active = vatGroups
      .filter((v) => v.Inactive !== 'tYES')
      .map((v): FieldOption => ({ value: v.Code, label: `${v.Code} - ${v.Name}`, code: v.Code }))
    const used = new Set(watchedRows.flatMap((row) => (row.kind === 'line' && row.VatGroup ? [row.VatGroup] : [])))

    return [...used].reduce((options, code) => {
      const group = vatGroups.find((v) => v.Code === code)
      return withCurrentOption(options, { value: code, label: group ? `${group.Code} - ${group.Name}` : code, code, isActive: false })
    }, active)
  }, [vatGroups, watchedRows])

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

  const insertRow = (index: number, row: QuotationRow) => {
    rows.insert(index, row)
    goToRow(index)
  }

  const appendRow = (row: QuotationRow) => {
    rows.append(row)
    goToRow(rows.fields.length)
  }

  const handleSelectAccount = (account: { Code: string; Name: string }) => {
    if (glPickerIndex !== null)
      form.setValue(`rows.${glPickerIndex}.AccountCode`, account.Code, { shouldValidate: true, shouldDirty: true })
    setGlPickerIndex(null)
  }

  const handleSelectItem = async (itemCode: string, itemName: string) => {
    const index = itemPickerIndex
    setItemPickerIndex(null)

    if (index === null) return

    form.setValue(`rows.${index}.ItemCode`, itemCode, { shouldValidate: true, shouldDirty: true })
    form.setValue(`rows.${index}.ItemDescription`, itemName, { shouldDirty: true })

    try {
      const response = await itemDefaultsAction.executeAsync({ itemCode, priceList })
      const defaults = response?.data

      if (!defaults) {
        toast.error('Could not load the item price and tax code from SAP.')
        return
      }

      form.setValue(`rows.${index}.ItemDescription`, defaults.ItemName, { shouldDirty: true })
      form.setValue(`rows.${index}.UnitPrice`, defaults.UnitPrice ?? 0, { shouldDirty: true })
      if (defaults.SalesVATGroup) form.setValue(`rows.${index}.VatGroup`, defaults.SalesVATGroup, { shouldDirty: true })
    } catch (err: any) {
      logger.error(err, '[QUOTATION_LINES_SELECT_ITEM_ERROR]:')
      toast.error('Could not load the item price and tax code from SAP.')
    }
  }

  const duplicateRow = (index: number) => {
    const row = form.getValues(`rows.${index}`)
    insertRow(index + 1, row.kind === 'line' ? { ...row, key: crypto.randomUUID(), LineNum: null } : { ...row, key: crypto.randomUUID() })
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
          {/* //* sap only shows text lines on item quotations */}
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
                {pageFields.map((field, localIndex) => (
                  <SortableRow key={field.fieldId} id={field.fieldId} index={localIndex}>
                    {(handleRef) => {
                      const index = pageStart + localIndex
                      const row = watchedRows[index] as QuotationRow | undefined
                      const kind = row?.kind ?? field.kind
                      const number = index + 1

                      const menu = (
                        <RowMenu
                          canRemove={kind === 'text' || lineCount > 1}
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
                            aria-label='Drag to reorder'
                          >
                            <Icons.gripVertical className='text-muted-foreground size-4' />
                          </Button>
                        </TableCell>
                      )

                      const rowNumber = <TableCell className='text-muted-foreground w-8 pt-3 align-top text-xs'>{number}</TableCell>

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

                      const lineTotal = row?.kind === 'line' ? computeLineTotal(row as QuotationLineRow, docType) : 0

                      return (
                        <>
                          {grip}
                          {rowNumber}

                          {!isService && (
                            <TableCell className='align-top'>
                              <PickerInput
                                name={`rows.${index}.ItemCode`}
                                placeholder='Click to pick an item'
                                onPick={() => setItemPickerIndex(index)}
                              />
                            </TableCell>
                          )}

                          <TableCell className='align-top'>
                            <TextareaField
                              control={form.control}
                              name={`rows.${index}.ItemDescription`}
                              isHideLabel
                              isAutoGrow
                              extendedProps={{ textareaProps: { rows: 1, className: 'min-h-9' } }}
                            />
                          </TableCell>

                          {isService && (
                            <TableCell className='align-top'>
                              <PickerInput
                                name={`rows.${index}.AccountCode`}
                                placeholder='Click to pick a G/L account'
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
                                  extendedProps={{ inputProps: NUMBER_INPUT }}
                                />
                              </TableCell>
                              <TableCell className='align-top'>
                                <InputField
                                  control={form.control}
                                  name={`rows.${index}.UnitPrice`}
                                  isHideLabel
                                  extendedProps={{ inputProps: NUMBER_INPUT }}
                                />
                              </TableCell>
                              <TableCell className='align-top'>
                                <InputField
                                  control={form.control}
                                  name={`rows.${index}.DiscountPercent`}
                                  isHideLabel
                                  extendedProps={{ inputProps: { ...NUMBER_INPUT, max: 100 } }}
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
                              data={vatOptions}
                              isLoading={isLookupsLoading}
                              isHideLabel
                            />
                          </TableCell>

                          <TableCell className='align-top'>
                            {isService ? (
                              <InputField
                                control={form.control}
                                name={`rows.${index}.LineTotal`}
                                isHideLabel
                                extendedProps={{ inputProps: NUMBER_INPUT }}
                              />
                            ) : (
                              <div className='bg-muted flex h-9 items-center justify-end rounded-md px-3 text-sm tabular-nums'>
                                {formatAmount(lineTotal)}
                              </div>
                            )}
                          </TableCell>

                          <TableCell className='w-12 align-top'>{menu}</TableCell>
                        </>
                      )
                    }}
                  </SortableRow>
                ))}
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

type PickerInputProps = { name: `rows.${number}.ItemCode` | `rows.${number}.AccountCode`; placeholder: string; onPick: () => void }

//* a read only code, clicking it opens its picker
function PickerInput({ name, placeholder, onPick }: PickerInputProps) {
  const form = useFormContext<SalesQuotationForm>()

  return (
    <InputField
      control={form.control}
      name={name}
      placeholder={placeholder}
      isHideLabel
      extendedProps={{ inputProps: { readOnly: true, onClick: onPick, className: 'cursor-pointer' } }}
    />
  )
}

type SortableRowProps = {
  id: string
  index: number
  children: (handleRef: (element: Element | null) => void) => React.ReactNode
}

//* only the grip starts a drag, so the inputs stay clickable
function SortableRow({ id, index, children }: SortableRowProps) {
  const { ref, handleRef, isDragging } = useSortable({ id, index })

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
