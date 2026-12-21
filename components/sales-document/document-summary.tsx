import { SapSalesDocument } from '@/types/sap'
import { Separator } from '@/components/ui/separator'
import { formatAmount, getDocumentDocTotals, round2 } from '@/lib/sales-document'

type DocumentSummaryProps = { document: SapSalesDocument; currency: string | null }

//* shared by sales quotations and sales orders, sap's own totals, before discount is worked back from them
export default function DocumentSummary({ document, currency }: DocumentSummaryProps) {
  const { discount, tax, total } = getDocumentDocTotals(document)
  const beforeDiscount = round2(total - tax + discount)

  return (
    <div className='bg-primary text-primary-foreground flex w-full flex-col gap-1 rounded-md p-4 text-sm shadow-sm lg:w-96'>
      <div className='flex items-center justify-between py-1'>
        <span className='text-primary-foreground/80'>Total Before Discount</span>
        <span className='tabular-nums'>{formatAmount(beforeDiscount, currency)}</span>
      </div>
      <div className='flex items-center justify-between py-1'>
        <span className='text-primary-foreground/80'>Discount ({formatAmount(document.DiscountPercent)}%)</span>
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
