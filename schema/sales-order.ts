import { z } from 'zod'

import { dataTableParamsSchema } from '@/schema/data-table'

//* field names match the service layer, rows hold lines and text rows in one ordered list

const text = (max: number) => z.string().trim().max(max, `Must be at most ${max} characters`)

//* blank number inputs read as 0
const amount = z.coerce.number().catch(0)

export const orderLineRowSchema = z.object({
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
  Currency: text(3), //* the unit price's currency, blank follows the order
  isPriceTyped: z.boolean(), //* typed or saved prices are never repriced
  //* the quotation line it was copied from, only sent on a new line
  BaseType: z.number().int().nullish(),
  BaseEntry: z.number().int().nullish(),
  BaseLine: z.number().int().nullish(),
  //* read from sap, the server checks them against the saved order
  isClosed: z.boolean().optional(),
  DeliveredQuantity: z.number().optional()
})

export const orderTextRowSchema = z.object({
  kind: z.literal('text'),
  key: z.string(),
  LineText: z.string().trim().min(1, 'Text is required').max(254, 'Must be at most 254 characters')
})

export const orderRowSchema = z.discriminatedUnion('kind', [orderLineRowSchema, orderTextRowSchema])

export const salesOrderFormSchema = z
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
    DocDueDate: z.date().nullable(), //* empty on a new order, sap asks for it like this
    TaxDate: z.date({ error: 'Document Date is required' }),
    SalesPersonCode: z.coerce.number().int(),
    DocumentsOwner: z.number().int().nullable(),
    OwnerName: z.string(),
    Comments: text(254),
    PayToCode: text(50),
    Address: z.string(),
    ShipToCode: text(50),
    Address2: z.string(),
    DiscountPercent: z.coerce.number().min(0, 'Must be 0 to 100').max(100, 'Must be 0 to 100').catch(0),
    //* terms and conditions udfs
    U_TC_Payment: z.string().trim(),
    U_TC_Delivery: z.string().trim(),
    U_TC_Validity: z.string().trim(),
    U_TC_ImplemService: z.string().trim(),
    U_TC_Remarks: z.string().trim(),
    U_TC_Assumptions: z.string().trim(),
    //* the quotation a new order was copied from, shown on the form only
    BaseQuotation: z.object({ DocEntry: z.number().int(), DocNo: z.string() }).nullable(),
    rows: z.array(orderRowSchema)
  })
  .superRefine((form, ctx) => {
    const isService = form.DocType === 'dDocument_Service'

    if (form.CurrencyType !== 'local' && !form.DocCurrency) {
      ctx.addIssue({ code: 'custom', path: ['DocCurrency'], message: 'Currency is required' })
    }

    if (!form.DocDueDate) {
      ctx.addIssue({ code: 'custom', path: ['DocDueDate'], message: 'Delivery Date is required' })
    }

    if (isService && form.rows.some((row) => row.kind === 'text')) {
      ctx.addIssue({ code: 'custom', path: ['rows'], message: 'Text lines are only allowed on Item orders' })
    }

    if (!form.rows.some((row) => row.kind === 'line')) {
      ctx.addIssue({ code: 'custom', path: ['rows'], message: 'Add at least one line' })
    }

    if (form.DocDueDate && form.DocDate && form.DocDueDate < form.DocDate) {
      ctx.addIssue({ code: 'custom', path: ['DocDueDate'], message: 'Delivery Date must be on or after the Posting Date' })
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

      //* sap keeps a partly delivered line at or above what went out
      const delivered = row.DeliveredQuantity ?? 0
      if (delivered > 0 && row.Quantity < delivered) issue('Quantity', `Quantity cannot be below the delivered ${delivered}`)
    })
  })

export const salesOrderDocEntrySchema = z.object({ docEntry: z.number().int().positive() })

//* the lookups the list page already fetched, sent along so each table request skips them
export const salesOrderTableLookupsSchema = z.object({
  salesPersons: z.array(z.object({ SalesEmployeeCode: z.number(), SalesEmployeeName: z.string() })),
  series: z.array(z.object({ Series: z.number(), Name: z.string() }))
})

export const salesOrderTableParamsSchema = dataTableParamsSchema.extend({ lookups: salesOrderTableLookupsSchema })

export type OrderLineRow = z.infer<typeof orderLineRowSchema>
export type OrderTextRow = z.infer<typeof orderTextRowSchema>
export type OrderRow = z.infer<typeof orderRowSchema>
export type SalesOrderForm = z.infer<typeof salesOrderFormSchema>
export type SalesOrderTableLookups = z.infer<typeof salesOrderTableLookupsSchema>
export type SalesOrderTableParams = z.infer<typeof salesOrderTableParamsSchema>
