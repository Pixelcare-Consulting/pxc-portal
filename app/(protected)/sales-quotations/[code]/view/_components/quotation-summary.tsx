import { SapQuotation } from '@/types/sap'
import { Separator } from '@/components/ui/separator'
import { formatAmount, getQuotationDocTotals, round2 } from '@/lib/sales-quotation'

type QuotationSummaryProps = { quotation: SapQuotation; currency: string | null }

//* sap's own totals, before discount is worked back from them
export default function QuotationSummary({ quotation, currency }: QuotationSummaryProps) {
  const { discount, tax, total } = getQuotationDocTotals(quotation)
  const beforeDiscount = round2(total - tax + discount)

  return (
    <div className='bg-primary text-primary-foreground flex w-full flex-col gap-1 rounded-md p-4 text-sm shadow-sm lg:w-96'>
      <div className='flex items-center justify-between py-1'>
        <span className='text-primary-foreground/80'>Total Before Discount</span>
        <span className='tabular-nums'>{formatAmount(beforeDiscount, currency)}</span>
      </div>
      <div className='flex items-center justify-between py-1'>
        <span className='text-primary-foreground/80'>Discount ({formatAmount(quotation.DiscountPercent)}%)</span>
        <span className='tabular-nums'>{formatAmount(discount, currency)}</span>
      </div>
      <div className='flex items-center justify-between py-1'>
        <span className='text-primary-foreground/80'>Tax</span>
        <span className='tabular-nums'>{formatAmount(tax, currency)}</span>
      </div>
      <Separator className='bg-primary-foreground/30 my-1' />
      <div className='flex items-center justify-between py-1 text-base font-bold'>
        <span>Total</span>
        <span className='tabular-nums'>{formatAmount(total, currency)}</span>
      </div>
    </div>
  )
}
