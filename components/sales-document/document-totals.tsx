'use client'

import { format } from 'date-fns'
import { useFormContext } from 'react-hook-form'

import { computeDocumentTotals, formatAmount } from '@/lib/sales-document'
import InputField from '@/components/forms/input-field'
import { Separator } from '@/components/ui/separator'
import { SalesDocumentFormBase } from '@/components/sales-document/document-lines-table'

type DocumentTotalsProps = {
  totals: ReturnType<typeof computeDocumentTotals>
  currency: string | null
  docDate: Date | null
  isRatesLoading: boolean
  missingCurrencies: string[] //* the document's and the lines' currencies sap has no rate for
}

//* shared by sales quotations and sales orders, worked out in the browser as you type, sap's own figures win once saved
export default function DocumentTotals({ totals, currency, docDate, isRatesLoading, missingCurrencies }: DocumentTotalsProps) {
  const form = useFormContext<SalesDocumentFormBase>()

  const missing = missingCurrencies

  return (
    <div className='bg-primary text-primary-foreground flex w-full flex-col gap-1 rounded-md p-4 text-sm shadow-sm lg:w-96'>
      {/* //* a line left out of the totals for want of a rate must not pass for a real total */}
      {!isRatesLoading && missing.length > 0 && (
        <div className='bg-destructive text-destructive-foreground mb-2 flex flex-col gap-2 rounded px-3 py-2 text-xs'>
          <span>
            No exchange rate for {missing.join(', ')} on {format(docDate ?? new Date(), 'yyyy-MM-dd')}. Update it in SAP.
          </span>
        </div>
      )}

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
