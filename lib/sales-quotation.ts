import { createId } from '@paralleldrive/cuid2'
import { addDays, format, parseISO, startOfDay } from 'date-fns'

import { QuotationLineRow, QuotationRow, SalesQuotationForm } from '@/schema/sales-quotation'
import { SapBPAddress, SapDocType, SapDocumentLine, SapDocumentSpecialLine, SapQuotation, SapQuotationBody, SapVatGroup } from '@/types/sap'
import { NO_SALES_EMPLOYEE_CODE } from '@/constants/business-partner'
import { DEFAULT_VALID_DAYS } from '@/constants/sales-quotation'
import { add, divide, multiply, round, subtract, toNumber } from '@/lib/math'

//* nan and blanks count as 0
const num = (value: unknown) => {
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

//* 10 becomes 0.1
const toRate = (percent: number) => divide(percent, 100)

//! not crypto.randomUUID, it is missing on plain http hosts
export function newRowKey() {
  return createId()
}

export function newLineRow(): QuotationLineRow {
  return {
    kind: 'line',
    key: newRowKey(),
    LineNum: null,
    ItemCode: '',
    ItemDescription: '',
    Quantity: 1,
    UnitPrice: 0,
    DiscountPercent: 0,
    VatGroup: '',
    AccountCode: '',
    LineTotal: 0
  }
}

export function newTextRow(): QuotationRow {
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
export function computeLineTotal(row: QuotationLineRow, docType: SapDocType) {
  if (docType === 'dDocument_Service') return round2(row.LineTotal)

  const net = subtract(1, toRate(row.DiscountPercent))
  return toNumber(round(multiply(row.Quantity, row.UnitPrice, net), 2))
}

//* tax is worked on each line after the document discount, then rounded once
export function computeQuotationTotals(rows: QuotationRow[], docType: SapDocType, discountPercent: number, rates: Map<string, number>) {
  const docDiscount = toRate(discountPercent)
  const afterDiscount = subtract(1, docDiscount)

  const lines = rows.filter((row): row is QuotationLineRow => row.kind === 'line')
  const lineTotals = lines.map((row) => computeLineTotal(row, docType))

  const beforeDiscount = round(add(...lineTotals), 2)
  const discount = round(multiply(beforeDiscount, docDiscount), 2)
  const tax = round(add(...lines.map((row, i) => multiply(lineTotals[i], afterDiscount, toRate(rates.get(row.VatGroup) ?? 0)))), 2)
  const total = round(add(subtract(beforeDiscount, discount), tax), 2)

  return { beforeDiscount: toNumber(beforeDiscount), discount: toNumber(discount), tax: toNumber(tax), total: toNumber(total) }
}

function toSapLine(row: QuotationLineRow, docType: SapDocType): SapDocumentLine {
  const lineNum = row.LineNum !== null ? { LineNum: row.LineNum } : {}
  const VatGroup = row.VatGroup || null

  if (docType === 'dDocument_Service') {
    return { ...lineNum, ItemDescription: row.ItemDescription, AccountCode: row.AccountCode, VatGroup, LineTotal: round2(row.LineTotal) }
  }

  return {
    ...lineNum,
    ItemCode: row.ItemCode,
    ItemDescription: row.ItemDescription || null,
    Quantity: num(row.Quantity),
    UnitPrice: num(row.UnitPrice),
    DiscountPercent: num(row.DiscountPercent),
    VatGroup
  }
}

//* lines keep their order, each text row hangs after the line above it
export function toSapDocumentRows(rows: QuotationRow[], docType: SapDocType) {
  const DocumentLines: SapDocumentLine[] = []
  const DocumentSpecialLines: SapDocumentSpecialLine[] = []
  let lineIndex = -1
  let orderNumber = 0

  for (const row of rows) {
    if (row.kind === 'line') {
      lineIndex++
      orderNumber = 0
      DocumentLines.push(toSapLine(row, docType))
    } else {
      //* order number keeps several text rows after the same line in place, 1 based
      orderNumber++
      DocumentSpecialLines.push({ LineType: 'dslt_Text', AfterLineNumber: lineIndex, OrderNumber: orderNumber, LineText: row.LineText })
    }
  }

  return { DocumentLines, DocumentSpecialLines }
}

//* text rows go back after their line, -1 ones first, sap's order kept within a line
export function fromSapDocumentRows(lines: SapDocumentLine[], specials: SapDocumentSpecialLine[], docType: SapDocType): QuotationRow[] {
  //* sap only shows text lines on item quotations, so a service one drops them and the next save clears them
  const texts = (docType === 'dDocument_Service' ? [] : (specials ?? []))
    .filter((special) => special.LineType === 'dslt_Text')
    .toSorted((a, b) => a.AfterLineNumber - b.AfterLineNumber || (a.OrderNumber ?? 0) - (b.OrderNumber ?? 0))
  const textsAfter = (index: number): QuotationRow[] =>
    texts.filter((t) => t.AfterLineNumber === index).map((t) => ({ kind: 'text', key: newRowKey(), LineText: t.LineText ?? '' }))

  const rows: QuotationRow[] = [...textsAfter(-1)]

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
      LineTotal: docType === 'dDocument_Service' ? num(line.LineTotal) : 0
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

const toSapDate = (date: Date) => format(date, 'yyyy-MM-dd')

//* form values to the service layer body, bp and type only go on create, owner only when the caller allows it
export function toSalesQuotationBody(form: SalesQuotationForm, isCreate: boolean, isOwnerIncluded: boolean): SapQuotationBody {
  const { DocumentLines, DocumentSpecialLines } = toSapDocumentRows(form.rows, form.DocType)

  return {
    ...(isCreate ? { CardCode: form.CardCode, DocType: form.DocType } : {}),
    ...(isOwnerIncluded ? { DocumentsOwner: form.DocumentsOwner } : {}),
    ContactPersonCode: form.ContactPersonCode,
    NumAtCard: form.NumAtCard || null,
    //* blank means local, left out so sap keeps its own default
    ...(form.DocCurrency ? { DocCurrency: form.DocCurrency } : {}),
    DocDate: toSapDate(form.DocDate),
    DocDueDate: toSapDate(form.DocDueDate),
    TaxDate: toSapDate(form.TaxDate),
    SalesPersonCode: form.SalesPersonCode,
    Comments: form.Comments || null,
    PayToCode: form.PayToCode || null,
    Address: form.Address || null,
    DiscountPercent: num(form.DiscountPercent),
    DocumentLines,
    DocumentSpecialLines
  }
}

const fromSapDate = (value?: string | null) => (value ? startOfDay(parseISO(value.slice(0, 10))) : new Date())

export function toSalesQuotationFormValues(q: SapQuotation, ownerName: string): SalesQuotationForm {
  return {
    DocEntry: q.DocEntry,
    DocType: q.DocType,
    CardCode: q.CardCode,
    CardName: q.CardName ?? '',
    ContactPersonCode: q.ContactPersonCode ?? null,
    NumAtCard: q.NumAtCard ?? '',
    CurrencyType: 'local', //* the form works out the real choice once it knows the company currencies
    DocCurrency: q.DocCurrency ?? '',
    DocDate: fromSapDate(q.DocDate),
    DocDueDate: fromSapDate(q.DocDueDate),
    TaxDate: fromSapDate(q.TaxDate),
    SalesPersonCode: q.SalesPersonCode ?? NO_SALES_EMPLOYEE_CODE,
    DocumentsOwner: q.DocumentsOwner ?? null,
    OwnerName: ownerName,
    Comments: q.Comments ?? '',
    PayToCode: q.PayToCode ?? '',
    Address: q.Address ?? '',
    DiscountPercent: num(q.DiscountPercent),
    rows: fromSapDocumentRows(q.DocumentLines, q.DocumentSpecialLines, q.DocType)
  }
}

export function getDefaultSalesQuotationValues(owner: { EmployeeID: number | null; name: string }): SalesQuotationForm {
  const today = startOfDay(new Date())

  return {
    DocEntry: null,
    DocType: 'dDocument_Items',
    CardCode: '',
    CardName: '',
    ContactPersonCode: null,
    NumAtCard: '',
    CurrencyType: 'local',
    DocCurrency: '',
    DocDate: today,
    DocDueDate: addDays(today, DEFAULT_VALID_DAYS),
    TaxDate: today,
    SalesPersonCode: NO_SALES_EMPLOYEE_CODE,
    DocumentsOwner: owner.EmployeeID,
    OwnerName: owner.name,
    Comments: '',
    PayToCode: '',
    Address: '',
    DiscountPercent: 0,
    rows: [newLineRow()]
  }
}

//* the bp address fields in the bp form's order, blanks skipped
export function formatBillToAddress(address?: SapBPAddress | null) {
  if (!address) return ''

  const cityLine = [address.City, address.ZipCode].filter((part) => part?.trim()).join(' ')
  const regionLine = [address.State, address.Country].filter((part) => part?.trim()).join(', ')

  return [address.AddressName2, address.AddressName3, address.Street, cityLine, regionLine].filter((part) => part?.trim()).join('\n')
}
