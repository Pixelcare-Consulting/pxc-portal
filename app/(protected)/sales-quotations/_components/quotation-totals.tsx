'use client'

import { useMemo } from 'react'
import { useFormContext, useWatch } from 'react-hook-form'

import { SalesQuotationForm } from '@/schema/sales-quotation'
import { SapVatGroup } from '@/types/sap'
import { computeQuotationTotals, formatAmount, getVatRate } from '@/lib/sales-quotation'
import InputField from '@/components/forms/input-field'
import { Separator } from '@/components/ui/separator'

type QuotationTotalsProps = { vatGroups: SapVatGroup[]; currency: string | null }

//* worked out in the browser as you type, sap's own figures win once saved
export default function QuotationTotals({ vatGroups, currency }: QuotationTotalsProps) {
  const form = useFormContext<SalesQuotationForm>()

  const [rows, docType, discountPercent, docDate] = useWatch({
    control: form.control,
    name: ['rows', 'DocType', 'DiscountPercent', 'DocDate']
  })

  const rates = useMemo(
    () => new Map(vatGroups.map((group) => [group.Code, getVatRate(group, docDate ?? new Date())])),
    [vatGroups, docDate]
  )

  const totals = computeQuotationTotals(rows ?? [], docType, Number(discountPercent), rates)

  return (
    <div className='bg-primary text-primary-foreground flex w-full flex-col gap-1 rounded-md p-4 text-sm shadow-sm lg:w-96'>
      <div className='flex items-center justify-between py-1'>
        <span className='text-primary-foreground/80'>Total Before Discount</span>
        <span className='tabular-nums'>{formatAmount(totals.beforeDiscount, currency)}</span>
      </div>

      <div className='flex items-start justify-between gap-3 py-1'>
        <div className='flex items-center gap-2'>
          <span className='text-primary-foreground/80'>Discount</span>
          <div className='w-24'>
            <InputField
              control={form.control}
              name='DiscountPercent'
              isHideLabel
              extendedProps={{
                inputProps: {
                  type: 'number',
                  step: '0.01',
                  min: 0,
                  max: 100,
                  className: 'bg-background text-foreground text-right tabular-nums'
                }
              }}
            />
          </div>
          <span className='text-primary-foreground/80'>%</span>
        </div>
        <span className='pt-2 tabular-nums'>{formatAmount(totals.discount, currency)}</span>
      </div>

      <div className='flex items-center justify-between py-1'>
        <span className='text-primary-foreground/80'>Tax</span>
        <span className='tabular-nums'>{formatAmount(totals.tax, currency)}</span>
      </div>

      <Separator className='bg-primary-foreground/30 my-1' />

      <div className='flex items-center justify-between py-1 text-base font-bold'>
        <span>Total</span>
        <span className='tabular-nums'>{formatAmount(totals.total, currency)}</span>
      </div>
    </div>
  )
}
