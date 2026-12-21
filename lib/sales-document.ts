//* shared by sales quotations and sales orders, the sap sales documents with the same lines
import { createId } from '@paralleldrive/cuid2'
import { format, parseISO, startOfDay } from 'date-fns'

import { SapBPAddress, SapDocType, SapDocumentLine, SapDocumentSpecialLine, SapSalesDocument, SapVatGroup } from '@/types/sap'
import { add, divide, multiply, round, subtract, toNumber } from '@/lib/math'
import { AppAbility } from '@/lib/rbac'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'

//* the pickers and lookups both forms use, create or edit on either module
export function canWriteSalesDocument(ability?: AppAbility | null) {
  const { CREATE, EDIT } = PERMISSIONS_ALLOWED_ACTIONS
  const { SALES_QUOTATIONS, SALES_ORDERS } = PERMISSIONS_CODES

  return [SALES_QUOTATIONS, SALES_ORDERS].some((subject) => !!ability?.can(CREATE, subject) || !!ability?.can(EDIT, subject))
}

//* a form row, both forms' row schemas fit this shape
export type DocumentLineRow = {
  kind: 'line'
  key: string
  LineNum: number | null //* null for a new line
  ItemCode: string
  ItemDescription: string
  Quantity: number
  UnitPrice: number
  DiscountPercent: number
  VatGroup: string
  AccountCode: string
  LineTotal: number
  Currency: string //* the unit price's currency, blank follows the document
  isPriceTyped: boolean //* typed or saved prices are never repriced
  //* sales orders only, the quotation line it was copied from
  BaseType?: number | null
  BaseEntry?: number | null
  BaseLine?: number | null
  //* sales orders only, read from sap and never sent back
  isClosed?: boolean
  DeliveredQuantity?: number
}

export type DocumentTextRow = { kind: 'text'; key: string; LineText: string }

export type DocumentRow = DocumentLineRow | DocumentTextRow

//* a new, duplicated or inserted line has no saved line, no base and nothing delivered
export const NEW_LINE_LINKS = { LineNum: null, BaseType: null, BaseEntry: null, BaseLine: null, isClosed: false, DeliveredQuantity: 0 }

//* nan and blanks count as 0
export const num = (value: unknown) => {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : 0
}

export function round2(n: number) {
  return toNumber(round(n, 2))
}

export function formatAmount(n: number, currency?: string | null) {
  const value = round2(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return currency ? `${currency} ${value}` : value
}

//! sap's LineTotal, DocTotal, VatSum and TotalDiscount are local currency, a foreign document's own amounts are the FC fields
//* a local document has rate 1, and at rate 1 both fields hold the same amount anyway
const isForeignDocument = (docRate?: number | null) => num(docRate ?? 1) !== 1

//* a line's total in the document currency
export function getDocLineTotal(line: SapDocumentLine, docRate?: number | null) {
  return num(isForeignDocument(docRate) ? line.RowTotalFC : line.LineTotal)
}

//* the document total in its own currency
export function getDocTotal(doc: Pick<SapSalesDocument, 'DocRate' | 'DocTotal' | 'DocTotalFc'>) {
  return num(isForeignDocument(doc.DocRate) ? doc.DocTotalFc : doc.DocTotal)
}

//* sap's totals in the document currency
export function getDocumentDocTotals(
  doc: Pick<SapSalesDocument, 'DocRate' | 'DocTotal' | 'DocTotalFc' | 'VatSum' | 'VatSumFc' | 'TotalDiscount' | 'TotalDiscountFC'>
) {
  const isForeign = isForeignDocument(doc.DocRate)

  return {
    discount: num(isForeign ? doc.TotalDiscountFC : doc.TotalDiscount),
    tax: num(isForeign ? doc.VatSumFc : doc.VatSum),
    total: getDocTotal(doc)
  }
}

//* the delivered part of a line, sap only keeps what is still open
export function getDeliveredQuantity(line: SapDocumentLine) {
  return Math.max(0, toNumber(subtract(num(line.Quantity), num(line.RemainingOpenQuantity ?? line.Quantity))))
}

//* 10 becomes 0.1
const toRate = (percent: number) => divide(percent, 100)

//! not crypto.randomUUID, it is missing on plain http hosts
export function newRowKey() {
  return createId()
}

export function newLineRow(): DocumentLineRow {
  return {
    kind: 'line',
    key: newRowKey(),
    ...NEW_LINE_LINKS,
    ItemCode: '',
    ItemDescription: '',
    Quantity: 1,
    UnitPrice: 0,
    DiscountPercent: 0,
    VatGroup: '',
    AccountCode: '',
    LineTotal: 0,
    Currency: '',
    isPriceTyped: false
  }
}

export function newTextRow(): DocumentTextRow {
  return { kind: 'text', key: newRowKey(), LineText: '' }
}

//* the rate in force on a date, the latest line that started on or before it
export function getVatRate(group?: SapVatGroup | null, on: Date = new Date()) {
  const day = format(on, 'yyyy-MM-dd')
  const lines = (group?.VatGroups_Lines ?? []).filter((line) => (line.Effectivefrom ?? '').slice(0, 10) <= day)
  if (lines.length < 1) return 0
  return num(lines.reduce((latest, line) => (line.Effectivefrom > latest.Effectivefrom ? line : latest)).Rate)
}

//* qty x price less the line discount, a service line is the typed amount
export function computeLineTotal(row: DocumentLineRow, docType: SapDocType) {
  if (docType === 'dDocument_Service') return round2(row.LineTotal)

  const net = subtract(1, toRate(row.DiscountPercent))
  return toNumber(round(multiply(row.Quantity, row.UnitPrice, net), 2))
}

//* blank until an item is picked, then the price's own currency
export function getLineCurrency(row: DocumentLineRow, docCurrency: string) {
  return row.Currency || docCurrency
}

//* rates are local currency per one unit, so the local amount is the bridge between the two
export function toDocAmount(amount: number, lineRate: number, docRate: number) {
  return toNumber(round(divide(multiply(amount, lineRate), docRate), 2))
}

export type DocumentCurrency = { docCurrency: string; rates: Record<string, number> }

//* each line in the document currency, tax on each line after the document discount, then rounded once
//* lineTotals follows rows, null for a text row or a line whose currency has no rate
export function computeDocumentTotals(
  rows: DocumentRow[],
  docType: SapDocType,
  discountPercent: number,
  vatRates: Map<string, number>,
  { docCurrency, rates }: DocumentCurrency
) {
  const docDiscount = toRate(discountPercent)
  const afterDiscount = subtract(1, docDiscount)
  const missing = new Set<string>()

  const lineTotals = rows.map((row): number | null => {
    if (row.kind !== 'line') return null

    const amount = computeLineTotal(row, docType)
    const lineCurrency = getLineCurrency(row, docCurrency)

    //* a service line is typed in the document currency, and one in the same currency needs no rate
    if (docType === 'dDocument_Service' || lineCurrency === docCurrency) return amount

    const [lineRate, docRate] = [rates[lineCurrency], rates[docCurrency]]
    if (!lineRate || !docRate) {
      ;[lineCurrency, docCurrency].forEach((code) => !rates[code] && missing.add(code))
      return null
    }

    return toDocAmount(amount, lineRate, docRate)
  })

  const lines = rows.flatMap((row, i) => (row.kind === 'line' && lineTotals[i] !== null ? [{ row, amount: lineTotals[i] }] : []))

  const beforeDiscount = round(add(0, ...lines.map((line) => line.amount)), 2)
  const discount = round(multiply(beforeDiscount, docDiscount), 2)
  const tax = round(add(0, ...lines.map((line) => multiply(line.amount, afterDiscount, toRate(vatRates.get(line.row.VatGroup) ?? 0)))), 2) // prettier-ignore
  const total = round(add(subtract(beforeDiscount, discount), tax), 2)

  return {
    beforeDiscount: toNumber(beforeDiscount),
    discount: toNumber(discount),
    tax: toNumber(tax),
    total: toNumber(total),
    lineTotals,
    missingCurrencies: [...missing].toSorted()
  }
}

function toSapLine(row: DocumentLineRow, docType: SapDocType, isForeign: boolean): SapDocumentLine {
  const lineNum = row.LineNum !== null ? { LineNum: row.LineNum } : {}
  //! sap only takes the base on a new line, a saved line keeps its own link
  const base = row.LineNum === null && row.BaseEntry ? { BaseType: row.BaseType, BaseEntry: row.BaseEntry, BaseLine: row.BaseLine } : {}
  const VatGroup = row.VatGroup || null

  if (docType === 'dDocument_Service') {
    //! sap reads LineTotal as local currency, a foreign amount goes in RowTotalFC
    const amount = isForeign ? { RowTotalFC: round2(row.LineTotal) } : { LineTotal: round2(row.LineTotal) }
    return { ...lineNum, ...base, ItemDescription: row.ItemDescription, AccountCode: row.AccountCode, VatGroup, ...amount }
  }

  return {
    ...lineNum,
    ...base,
    ItemCode: row.ItemCode,
    ItemDescription: row.ItemDescription || null,
    Quantity: num(row.Quantity),
    UnitPrice: num(row.UnitPrice),
    //* the price's own currency, sap converts the line into the document currency
    ...(row.Currency ? { Currency: row.Currency } : {}),
    DiscountPercent: num(row.DiscountPercent),
    VatGroup
  }
}

//* lines keep their order, each text row hangs after the line above it
export function toSapDocumentRows(rows: DocumentRow[], docType: SapDocType, isForeign: boolean) {
  const DocumentLines: SapDocumentLine[] = []
  const DocumentSpecialLines: SapDocumentSpecialLine[] = []
  let lineIndex = -1
  let orderNumber = 0

  for (const row of rows) {
    if (row.kind === 'line') {
      lineIndex++
      orderNumber = 0
      DocumentLines.push(toSapLine(row, docType, isForeign))
    } else {
      //* order number keeps several text rows after the same line in place, 1 based
      orderNumber++
      DocumentSpecialLines.push({ LineType: 'dslt_Text', AfterLineNumber: lineIndex, OrderNumber: orderNumber, LineText: row.LineText })
    }
  }

  return { DocumentLines, DocumentSpecialLines }
}

//* text rows go back after their line, -1 ones first, sap's order kept within a line
export function fromSapDocumentRows(
  lines: SapDocumentLine[],
  specials: SapDocumentSpecialLine[],
  docType: SapDocType,
  docRate?: number | null,
  docCurrency?: string | null
): DocumentRow[] {
  //* sap only shows text lines on item documents, so a service one drops them and the next save clears them
  const texts = (docType === 'dDocument_Service' ? [] : (specials ?? []))
    .filter((special) => special.LineType === 'dslt_Text')
    .toSorted((a, b) => a.AfterLineNumber - b.AfterLineNumber || (a.OrderNumber ?? 0) - (b.OrderNumber ?? 0))
  const textsAfter = (index: number): DocumentRow[] =>
    texts.filter((t) => t.AfterLineNumber === index).map((t) => ({ kind: 'text', key: newRowKey(), LineText: t.LineText ?? '' }))

  const rows: DocumentRow[] = [...textsAfter(-1)]

  ;(lines ?? []).forEach((line, index) => {
    rows.push({
      kind: 'line',
      key: newRowKey(),
      LineNum: line.LineNum ?? null,
      ItemCode: line.ItemCode ?? '',
      ItemDescription: line.ItemDescription ?? '',
      Quantity: num(line.Quantity),
      UnitPrice: num(line.UnitPrice),
      DiscountPercent: num(line.DiscountPercent),
      VatGroup: line.VatGroup ?? '',
      AccountCode: line.AccountCode ?? '',
      LineTotal: docType === 'dDocument_Service' ? getDocLineTotal(line, docRate) : 0,
      //* only a currency other than the document's is the line's own, the rest follows the document
      Currency: line.Currency && line.Currency !== docCurrency ? line.Currency : '',
      isPriceTyped: true, //* a saved price stays as saved
      BaseType: line.BaseType ?? null,
      BaseEntry: line.BaseEntry ?? null,
      BaseLine: line.BaseLine ?? null,
      isClosed: line.LineStatus === 'bost_Close',
      DeliveredQuantity: getDeliveredQuantity(line)
    })
    rows.push(...textsAfter(index))
  })

  //* text pointing past the last line still shows, at the end
  const lastIndex = (lines ?? []).length - 1
  texts
    .filter((t) => t.AfterLineNumber > lastIndex)
    .forEach((t) => rows.push({ kind: 'text', key: newRowKey(), LineText: t.LineText ?? '' }))

  return rows
}

export const toSapDate = (date: Date) => format(date, 'yyyy-MM-dd')

export const fromSapDate = (value?: string | null) => (value ? startOfDay(parseISO(value.slice(0, 10))) : new Date())

//* the bp address fields in the bp form's order, blanks skipped, for bill-to and ship-to
export function formatBpAddress(address?: SapBPAddress | null) {
  if (!address) return ''

  const cityLine = [address.City, address.ZipCode].filter((part) => part?.trim()).join(' ')
  const regionLine = [address.State, address.Country].filter((part) => part?.trim()).join(', ')

  return [address.AddressName2, address.AddressName3, address.Street, cityLine, regionLine].filter((part) => part?.trim()).join('\n')
}

export type DocumentSeries = { Series: number; Name: string }

//* spaces, dashes and case are ignored when matching a no.
const toNoKey = (value: string) => value.toLowerCase().replace(/[\s\-_/.]/g, '')

//! a plain number skips the series name match, '25' would otherwise pull in every document of a series like SQ-2025
export function isDocNoNumberOnly(term?: string) {
  return !!term && /^\d+$/.test(toNoKey(term))
}

//* extra matches for the no. column, or-ed into the normal search so other columns still match
//* a number matches the doc number, a series name from sap followed by a number matches that series and number
export function buildDocNoClauses(term: string | undefined, series: DocumentSeries[]) {
  const key = term ? toNoKey(term) : ''
  if (!key) return []

  const clauses = /^\d+$/.test(key) ? [`DocNum eq ${Number(key)}`] : []

  for (const s of series) {
    const seriesKey = toNoKey(s.Name)
    const rest = seriesKey && key.startsWith(seriesKey) ? key.slice(seriesKey.length) : ''

    if (/^\d+$/.test(rest)) clauses.push(`(Series eq ${s.Series} and DocNum eq ${Number(rest)})`)
  }

  return clauses
}
