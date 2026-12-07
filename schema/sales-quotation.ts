import { z } from 'zod'

import { dataTableParamsSchema } from '@/schema/data-table'

//* field names match the service layer, rows hold lines and text rows in one ordered list

const text = (max: number) => z.string().trim().max(max, `Must be at most ${max} characters`)

//* blank number inputs read as 0
const amount = z.coerce.number().catch(0)

export const quotationLineRowSchema = z.object({
  kind: z.literal('line'),
  key: z.string(),
  LineNum: z.number().int().nullable(), //* null for a new line
  ItemCode: text(50),
  ItemDescription: text(200),
  Quantity: amount,
  UnitPrice: amount,
  DiscountPercent: z.coerce.number().min(0, 'Must be 0 to 100').max(100, 'Must be 0 to 100').catch(0),
  VatGroup: text(8),
  AccountCode: text(15),
  LineTotal: amount,
  Currency: text(3), //* the unit price's currency, blank follows the quotation
  isPriceTyped: z.boolean() //* typed or saved prices are never repriced
})

export const quotationTextRowSchema = z.object({
  kind: z.literal('text'),
  key: z.string(),
  LineText: z.string().trim().min(1, 'Text is required').max(254, 'Must be at most 254 characters')
})

export const quotationRowSchema = z.discriminatedUnion('kind', [quotationLineRowSchema, quotationTextRowSchema])

export const salesQuotationFormSchema = z
  .object({
    DocEntry: z.number().int().nullable(), //* null on create, sap assigns it
    DocType: z.enum(['dDocument_Items', 'dDocument_Service'], { message: 'Item/Service Type is required' }),
    CardCode: z.string().trim().min(1, 'Business partner is required'),
    CardName: text(100),
    //* a cleared picker sends '', which must stay null and not become 0
    ContactPersonCode: z.preprocess((v) => (v === '' || v === null || v === undefined ? null : Number(v)), z.number().int().nullable()),
    NumAtCard: text(100),
    //* sap's local, system or bp currency choice, DocCurrency holds the code it resolves to, blank is local
    CurrencyType: z.enum(['local', 'system', 'bp']),
    DocCurrency: text(3),
    DocDate: z.date({ error: 'Posting Date is required' }),
    DocDueDate: z.date({ error: 'Valid Until is required' }),
    TaxDate: z.date({ error: 'Document Date is required' }),
    SalesPersonCode: z.coerce.number().int(),
    DocumentsOwner: z.number().int().nullable(),
    OwnerName: z.string(),
    Comments: text(254),
    PayToCode: text(50),
    Address: z.string(),
    DiscountPercent: z.coerce.number().min(0, 'Must be 0 to 100').max(100, 'Must be 0 to 100').catch(0),
    //* terms and conditions udfs
    U_TC_Payment: z.string().trim(),
    U_TC_Delivery: z.string().trim(),
    U_TC_Validity: z.string().trim(),
    U_TC_ImplemService: z.string().trim(),
    U_TC_Remarks: z.string().trim(),
    U_TC_Assumptions: z.string().trim(),
    rows: z.array(quotationRowSchema)
  })
  .superRefine((form, ctx) => {
    const isService = form.DocType === 'dDocument_Service'

    if (form.CurrencyType !== 'local' && !form.DocCurrency) {
      ctx.addIssue({ code: 'custom', path: ['DocCurrency'], message: 'Currency is required' })
    }

    if (isService && form.rows.some((row) => row.kind === 'text')) {
      ctx.addIssue({ code: 'custom', path: ['rows'], message: 'Text lines are only allowed on Item quotations' })
    }

    if (!form.rows.some((row) => row.kind === 'line')) {
      ctx.addIssue({ code: 'custom', path: ['rows'], message: 'Add at least one line' })
    }

    if (form.DocDueDate && form.DocDate && form.DocDueDate < form.DocDate) {
      ctx.addIssue({ code: 'custom', path: ['DocDueDate'], message: 'Valid Until must be on or after the Posting Date' })
    }

    form.rows.forEach((row, i) => {
      if (row.kind !== 'line') return

      const issue = (field: string, message: string) => ctx.addIssue({ code: 'custom', path: ['rows', i, field], message })

      if (isService) {
        if (!row.ItemDescription) issue('ItemDescription', 'Description is required')
        if (!row.AccountCode) issue('AccountCode', 'G/L Account is required')
        if (!(row.LineTotal > 0)) issue('LineTotal', 'Amount must be more than 0')
        return
      }

      if (!row.ItemCode) issue('ItemCode', 'Item is required')
      if (!(row.Quantity > 0)) issue('Quantity', 'Quantity must be more than 0')
      if (row.UnitPrice < 0) issue('UnitPrice', 'Unit Price cannot be negative')
    })
  })

export const salesQuotationDocEntrySchema = z.object({ docEntry: z.number().int().positive() })

const sapDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be yyyy-MM-dd')

//* no customer means no sap price, only the item's name and tax code
export const itemDefaultsParamsSchema = z.object({
  itemCode: z.string().trim().min(1),
  cardCode: z.string().trim().nullish(),
  quantity: z.number().positive().catch(1),
  date: sapDate
})

export const currencyRatesParamsSchema = z.object({ currencies: z.array(z.string().trim().max(3)).max(20), date: sapDate })

//* the lookups the list page already fetched, sent along so each table request skips them
export const salesQuotationTableLookupsSchema = z.object({
  salesPersons: z.array(z.object({ SalesEmployeeCode: z.number(), SalesEmployeeName: z.string() })),
  series: z.array(z.object({ Series: z.number(), Name: z.string() }))
})

export const salesQuotationTableParamsSchema = dataTableParamsSchema.extend({ lookups: salesQuotationTableLookupsSchema })

export const quotationBpPickerParamsSchema = dataTableParamsSchema
export const itemPickerParamsSchema = dataTableParamsSchema

export type QuotationLineRow = z.infer<typeof quotationLineRowSchema>
export type QuotationTextRow = z.infer<typeof quotationTextRowSchema>
export type QuotationRow = z.infer<typeof quotationRowSchema>
export type SalesQuotationForm = z.infer<typeof salesQuotationFormSchema>
export type ItemDefaultsParams = z.infer<typeof itemDefaultsParamsSchema>
export type SalesQuotationTableLookups = z.infer<typeof salesQuotationTableLookupsSchema>
export type SalesQuotationTableParams = z.infer<typeof salesQuotationTableParamsSchema>
