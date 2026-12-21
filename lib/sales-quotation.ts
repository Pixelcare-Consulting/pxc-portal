import { addDays, startOfDay } from 'date-fns'

import { SalesQuotationForm } from '@/schema/sales-quotation'
import { SapQuotation, SapQuotationBody } from '@/types/sap'
import { NO_SALES_EMPLOYEE_CODE } from '@/constants/business-partner'
import { DEFAULT_VALID_DAYS } from '@/constants/sales-quotation'
import { fromSapDate, fromSapDocumentRows, newLineRow, num, toSapDate, toSapDocumentRows } from '@/lib/sales-document'

//* form values to the service layer body, bp and type only go on create, owner only when the caller allows it
export function toSalesQuotationBody(
  form: SalesQuotationForm,
  isCreate: boolean,
  isOwnerIncluded: boolean,
  localCurrency: string | null
): SapQuotationBody {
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
    DocDueDate: toSapDate(form.DocDueDate),
    TaxDate: toSapDate(form.TaxDate),
    SalesPersonCode: form.SalesPersonCode,
    Comments: form.Comments || null,
    PayToCode: form.PayToCode || null,
    Address: form.Address || null,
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
    U_TC_Payment: q.U_TC_Payment ?? '',
    U_TC_Delivery: q.U_TC_Delivery ?? '',
    U_TC_Validity: q.U_TC_Validity ?? '',
    U_TC_ImplemService: q.U_TC_ImplemService ?? '',
    U_TC_Remarks: q.U_TC_Remarks ?? '',
    U_TC_Assumptions: q.U_TC_Assumptions ?? '',
    rows: fromSapDocumentRows(q.DocumentLines, q.DocumentSpecialLines, q.DocType, q.DocRate, q.DocCurrency)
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
    U_TC_Payment: '',
    U_TC_Delivery: '',
    U_TC_Validity: '',
    U_TC_ImplemService: '',
    U_TC_Remarks: '',
    U_TC_Assumptions: '',
    rows: [newLineRow()]
  }
}
