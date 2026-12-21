import { startOfDay } from 'date-fns'

import { SalesOrderForm } from '@/schema/sales-order'
import { SapDocumentLine, SapOrder, SapOrderBody, SapQuotation } from '@/types/sap'
import { NO_SALES_EMPLOYEE_CODE } from '@/constants/business-partner'
import { QUOTATION_OBJECT_CODE } from '@/constants/sales-quotation'
import {
  DocumentRow,
  fromSapDate,
  fromSapDocumentRows,
  getDeliveredQuantity,
  newLineRow,
  num,
  toSapDate,
  toSapDocumentRows
} from '@/lib/sales-document'

//* form values to the service layer body, bp and type only go on create, owner only when the caller allows it
export function toSalesOrderBody(
  form: SalesOrderForm,
  isCreate: boolean,
  isOwnerIncluded: boolean,
  localCurrency: string | null
): SapOrderBody {
  //* blank is local
  const isForeign = !!form.DocCurrency && form.DocCurrency !== localCurrency
  const { DocumentLines, DocumentSpecialLines } = toSapDocumentRows(form.rows, form.DocType, isForeign)

  return {
    ...(isCreate ? { CardCode: form.CardCode, DocType: form.DocType } : {}),
    ...(isOwnerIncluded ? { DocumentsOwner: form.DocumentsOwner } : {}),
    ContactPersonCode: form.ContactPersonCode,
    NumAtCard: form.NumAtCard || null,
    //* blank means local, left out so sap keeps its own default
    ...(form.DocCurrency ? { DocCurrency: form.DocCurrency } : {}),
    DocDate: toSapDate(form.DocDate),
    //! the schema requires it, null never reaches here
    DocDueDate: toSapDate(form.DocDueDate as Date),
    TaxDate: toSapDate(form.TaxDate),
    SalesPersonCode: form.SalesPersonCode,
    Comments: form.Comments || null,
    PayToCode: form.PayToCode || null,
    Address: form.Address || null,
    ShipToCode: form.ShipToCode || null,
    Address2: form.Address2 || null,
    DiscountPercent: num(form.DiscountPercent),
    U_TC_Payment: form.U_TC_Payment || null,
    U_TC_Delivery: form.U_TC_Delivery || null,
    U_TC_Validity: form.U_TC_Validity || null,
    U_TC_ImplemService: form.U_TC_ImplemService || null,
    U_TC_Remarks: form.U_TC_Remarks || null,
    U_TC_Assumptions: form.U_TC_Assumptions || null,
    DocumentLines,
    DocumentSpecialLines
  }
}

export function toSalesOrderFormValues(o: SapOrder, ownerName: string): SalesOrderForm {
  return {
    DocEntry: o.DocEntry,
    DocType: o.DocType,
    CardCode: o.CardCode,
    CardName: o.CardName ?? '',
    ContactPersonCode: o.ContactPersonCode ?? null,
    NumAtCard: o.NumAtCard ?? '',
    CurrencyType: 'local', //* the form works out the real choice once it knows the company currencies
    DocCurrency: o.DocCurrency ?? '',
    DocDate: fromSapDate(o.DocDate),
    DocDueDate: fromSapDate(o.DocDueDate),
    TaxDate: fromSapDate(o.TaxDate),
    SalesPersonCode: o.SalesPersonCode ?? NO_SALES_EMPLOYEE_CODE,
    DocumentsOwner: o.DocumentsOwner ?? null,
    OwnerName: ownerName,
    Comments: o.Comments ?? '',
    PayToCode: o.PayToCode ?? '',
    Address: o.Address ?? '',
    ShipToCode: o.ShipToCode ?? '',
    Address2: o.Address2 ?? '',
    DiscountPercent: num(o.DiscountPercent),
    U_TC_Payment: o.U_TC_Payment ?? '',
    U_TC_Delivery: o.U_TC_Delivery ?? '',
    U_TC_Validity: o.U_TC_Validity ?? '',
    U_TC_ImplemService: o.U_TC_ImplemService ?? '',
    U_TC_Remarks: o.U_TC_Remarks ?? '',
    U_TC_Assumptions: o.U_TC_Assumptions ?? '',
    BaseQuotation: null,
    rows: fromSapDocumentRows(o.DocumentLines, o.DocumentSpecialLines, o.DocType, o.DocRate, o.DocCurrency)
  }
}

export function getDefaultSalesOrderValues(owner: { EmployeeID: number | null; name: string }): SalesOrderForm {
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
    DocDueDate: null, //* sap leaves the delivery date empty on a new order
    TaxDate: today,
    SalesPersonCode: NO_SALES_EMPLOYEE_CODE,
    DocumentsOwner: owner.EmployeeID,
    OwnerName: owner.name,
    Comments: '',
    PayToCode: '',
    Address: '',
    ShipToCode: '',
    Address2: '',
    DiscountPercent: 0,
    U_TC_Payment: '',
    U_TC_Delivery: '',
    U_TC_Validity: '',
    U_TC_ImplemService: '',
    U_TC_Remarks: '',
    U_TC_Assumptions: '',
    BaseQuotation: null,
    rows: [newLineRow()]
  }
}

//* sap's copy to, every header but valid until, dates today, ship-to left for the bp default
//* only open lines come over, each at its open quantity with the quoted price and discount
export function toSalesOrderValuesFromQuotation(q: SapQuotation, quotationNo: string, ownerName: string): SalesOrderForm {
  const today = startOfDay(new Date())
  const isService = q.DocType === 'dDocument_Service'
  const linesByNum = new Map(q.DocumentLines.map((line) => [line.LineNum, line]))

  //* a closed line is dropped, the text rows around it stay where they are
  const rows = fromSapDocumentRows(q.DocumentLines, q.DocumentSpecialLines, q.DocType, q.DocRate, q.DocCurrency).flatMap(
    (row): DocumentRow[] => {
      if (row.kind !== 'line') return [row]
      if (row.isClosed) return []

      const line = linesByNum.get(row.LineNum ?? undefined)
      const openQuantity = num(line?.RemainingOpenQuantity ?? row.Quantity)

      return [
        {
          ...row,
          LineNum: null,
          BaseType: Number(QUOTATION_OBJECT_CODE),
          BaseEntry: q.DocEntry,
          BaseLine: row.LineNum,
          isClosed: false,
          DeliveredQuantity: 0,
          ...(isService ? {} : { Quantity: openQuantity })
        }
      ]
    }
  )

  return {
    DocEntry: null,
    DocType: q.DocType,
    CardCode: q.CardCode,
    CardName: q.CardName ?? '',
    ContactPersonCode: q.ContactPersonCode ?? null,
    NumAtCard: q.NumAtCard ?? '',
    CurrencyType: 'local', //* the form works out the real choice once it knows the company currencies
    DocCurrency: q.DocCurrency ?? '',
    DocDate: today,
    DocDueDate: null,
    TaxDate: today,
    SalesPersonCode: q.SalesPersonCode ?? NO_SALES_EMPLOYEE_CODE,
    DocumentsOwner: q.DocumentsOwner ?? null,
    OwnerName: ownerName,
    Comments: q.Comments ?? '',
    PayToCode: q.PayToCode ?? '',
    Address: q.Address ?? '',
    ShipToCode: '',
    Address2: '',
    DiscountPercent: num(q.DiscountPercent),
    U_TC_Payment: q.U_TC_Payment ?? '',
    U_TC_Delivery: q.U_TC_Delivery ?? '',
    U_TC_Validity: q.U_TC_Validity ?? '',
    U_TC_ImplemService: q.U_TC_ImplemService ?? '',
    U_TC_Remarks: q.U_TC_Remarks ?? '',
    U_TC_Assumptions: q.U_TC_Assumptions ?? '',
    BaseQuotation: { DocEntry: q.DocEntry, DocNo: quotationNo },
    rows
  }
}

//* sap's rules for delivered lines, checked against the saved order since the form's own flags can be sent wrong
export function checkOrderLineRules(rows: DocumentRow[], savedLines: SapDocumentLine[], isService: boolean): string | null {
  const field = isService ? 'AccountCode' : 'ItemCode'

  for (const saved of savedLines) {
    const delivered = getDeliveredQuantity(saved)
    const isClosed = saved.LineStatus === 'bost_Close'
    if (!isClosed && delivered <= 0) continue

    const index = rows.findIndex((row) => row.kind === 'line' && row.LineNum === saved.LineNum)
    const row = rows[index]
    const name = saved[field] || saved.ItemDescription || `line ${num(saved.LineNum) + 1}`

    if (!row || row.kind !== 'line') return `${name} is delivered and cannot be removed.`

    const no = index + 1
    if (row[field] !== (saved[field] ?? '')) return `Row ${no}: the item of a delivered line cannot be changed.`

    if (isClosed && !isService && (num(row.Quantity) !== num(saved.Quantity) || num(row.UnitPrice) !== num(saved.UnitPrice))) {
      return `Row ${no}: a delivered line cannot be changed.`
    }

    //! sap rejects these on a partly delivered item line with ODBC -1029, so stop before the call
    const isPriceChanged =
      num(row.UnitPrice) !== num(saved.UnitPrice) ||
      num(row.DiscountPercent) !== num(saved.DiscountPercent) ||
      row.VatGroup !== (saved.VatGroup ?? '')

    if (!isService && isPriceChanged) return `Row ${no}: the price, discount and tax code of a delivered line cannot be changed.`

    if (!isService && num(row.Quantity) < delivered) return `Row ${no}: Quantity cannot be below the delivered ${delivered}.`
  }

  return null
}
