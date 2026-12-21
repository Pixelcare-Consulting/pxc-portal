//* shared by sales quotations and sales orders, the sap sales documents with the same lines
import { SapDocType, SapSalesDocument } from '@/types/sap'

export const DOC_TYPE_OPTIONS: { value: SapDocType; label: string }[] = [
  { value: 'dDocument_Items', label: 'Item' },
  { value: 'dDocument_Service', label: 'Service' }
]

export type CurrencyType = 'local' | 'system' | 'bp'

//* same choices and labels as the sap client
export const CURRENCY_TYPE_OPTIONS: { value: CurrencyType; label: string }[] = [
  { value: 'local', label: 'Local Currency' },
  { value: 'system', label: 'System Currency' },
  { value: 'bp', label: 'BP Currency' }
]

type CompanyCurrencies = { localCurrency: string | null; systemCurrency: string | null }

//* which choice a saved currency code came from, local wins when local and system are the same code
export function toCurrencyType(code: string | null | undefined, { localCurrency, systemCurrency }: CompanyCurrencies): CurrencyType {
  if (!code || code === localCurrency) return 'local'
  if (code === systemCurrency) return 'system'
  return 'bp'
}

//* e.g. BP Currency (USD), for the view page
export function toCurrencyTypeLabel(code: string | null | undefined, currencies: CompanyCurrencies) {
  const type = toCurrencyType(code, currencies)
  const label = CURRENCY_TYPE_OPTIONS.find((option) => option.value === type)!.label
  const resolved = code || currencies.localCurrency

  return resolved ? `${label} (${resolved})` : label
}

export type DocumentStatus = 'Open' | 'Closed' | 'Cancelled'

export const DOCUMENT_STATUS_OPTIONS: { value: DocumentStatus; label: string }[] = [
  { value: 'Open', label: 'Open' },
  { value: 'Closed', label: 'Closed' },
  { value: 'Cancelled', label: 'Cancelled' }
]

//* sap keeps cancelled apart from the status
export function toDocumentStatus(doc: Pick<SapSalesDocument, 'DocumentStatus' | 'Cancelled'>): DocumentStatus {
  if (doc.Cancelled === 'tYES') return 'Cancelled'
  return doc.DocumentStatus === 'bost_Open' ? 'Open' : 'Closed'
}

//* the no. users see in sap, e.g. SQ-2026 - 25, just the number when the series is unknown
export function formatDocNo(seriesName: string | null | undefined, docNum: number) {
  return seriesName ? `${seriesName} - ${docNum}` : String(docNum)
}

//* only an open document can be edited
export function isDocumentOpen(doc: Pick<SapSalesDocument, 'DocumentStatus' | 'Cancelled'>) {
  return toDocumentStatus(doc) === 'Open'
}
