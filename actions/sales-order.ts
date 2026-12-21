'use server'

import { action, authenticationMiddleware, tenantMiddleware } from '@/lib/safe-action'
import { logger } from '@/lib/logger'
import { sapFetch, sapFetchAll } from '@/lib/sap/service-layer'
import { buildSapFilter, buildSapTableQuery, SapTableConfig } from '@/lib/sap/odata'
import { toSapFailure, withoutNulls } from '@/lib/sap/utils'
import { checkOrderLineRules, toSalesOrderBody } from '@/lib/sales-order'
import { DocumentRow, DocumentSeries, buildDocNoClauses, isDocNoNumberOnly } from '@/lib/sales-document'
import { checkBpActive } from '@/actions/business-partner'
import {
  SalesQuotationLookups,
  checkInactiveVatGroups,
  getCompanyCurrencies,
  getCurrentOwner,
  getDocumentSeries,
  getQuotationSeries,
  getSalesQuotationLookups
} from '@/actions/sales-quotation'
import { SalesOrderForm, SalesOrderTableParams, salesOrderFormSchema, salesOrderTableParamsSchema } from '@/schema/sales-order'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { ORDER_OBJECT_CODE } from '@/constants/sales-order'
import { QUOTATION_OBJECT_CODE } from '@/constants/sales-quotation'
import { formatDocNo, isDocumentOpen } from '@/constants/sales-document'
import { SUPER_USER_ROLE_KEY } from '@/constants/role'
import { SapOrder } from '@/types/sap'

//* only the columns the list shows
const ORDER_LIST_SELECT =
  'DocEntry,DocNum,Series,CardCode,CardName,DocDate,DocDueDate,DocumentStatus,Cancelled,SalesPersonCode,DocCurrency,DocRate,DocTotal,DocTotalFc'

//! one message for every stale copy, sap itself only says a base document is closed
const STALE_COPY_MESSAGE = 'The quotation changed since you opened it. Copy it again.'

export type SalesOrderRow = Pick<
  SapOrder,
  | 'DocEntry'
  | 'DocNum'
  | 'Series'
  | 'CardCode'
  | 'CardName'
  | 'DocDate'
  | 'DocDueDate'
  | 'DocumentStatus'
  | 'Cancelled'
  | 'SalesPersonCode'
  | 'DocCurrency'
  | 'DocRate'
  | 'DocTotal'
  | 'DocTotalFc'
> & { DocNo: string; SalesEmployeeName: string | null }

//* same lookups as quotations, with the order series
export type SalesOrderLookups = SalesQuotationLookups

export async function getOrderSeries(dbCode: string): Promise<DocumentSeries[]> {
  return getDocumentSeries(dbCode, ORDER_OBJECT_CODE)
}

export async function getOrderSeriesName(dbCode: string | null, series?: number | null) {
  if (!dbCode || !series) return null
  return (await getOrderSeries(dbCode)).find((s) => s.Series === series)?.Name ?? null
}

export async function getSalesOrderLookups(dbCode: string): Promise<SalesOrderLookups> {
  const [lookups, series] = await Promise.all([getSalesQuotationLookups(dbCode), getOrderSeries(dbCode)])
  return { ...lookups, series }
}

export const getSalesOrderLookupsClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .action(async ({ ctx }) => getSalesOrderLookups(ctx.dbCode))

//* the page decides what a failure means, a 404 is a missing record
export async function getSalesOrderByDocEntry(dbCode: string | null, docEntry?: number | null) {
  if (!dbCode || !docEntry) return null

  //! no $select, sap returns DocumentSpecialLines empty whenever the query selects fields
  const result = await sapFetch(dbCode, 'orders.get', { params: { docEntry } })

  if (!result.ok) {
    logger.error({ docEntry, code: result.code, status: result.status }, `[GET_SALES_ORDER_BY_DOC_ENTRY_ERROR]: ${result.message}`)
  }

  return result
}

//* the no. of each quotation the order's lines were copied from, keyed by doc entry
export async function getBaseQuotationNos(dbCode: string | null, docEntries: number[]): Promise<Record<number, string>> {
  const entries = [...new Set(docEntries)]
  if (!dbCode || entries.length === 0) return {}

  const [list, series] = await Promise.all([
    sapFetch(dbCode, 'quotations.list', {
      query: { $select: 'DocEntry,DocNum,Series', $filter: entries.map((entry) => `DocEntry eq ${Number(entry)}`).join(' or ') }
    }),
    getQuotationSeries(dbCode)
  ])

  if (!list.ok) {
    logger.error({ code: list.code, status: list.status }, `[GET_BASE_QUOTATION_NOS_ERROR]: ${list.message}`)
    return {}
  }

  const seriesNames = new Map(series.map((s) => [s.Series, s.Name]))
  return Object.fromEntries(list.data.value.map((q) => [q.DocEntry, formatDocNo(seriesNames.get(q.Series), q.DocNum)]))
}

export async function getDataTableSalesOrdersSvr(dbCode: string, params: SalesOrderTableParams) {
  try {
    const { salesPersons, series } = params.lookups

    const config: SapTableConfig = {
      globalColumns: ['DocNum', 'CardCode', 'CardName', 'SalesEmployeeName'],
      matchNothing: 'DocEntry eq -1', //* a doc entry is never negative
      columns: {
        //* the series part of the no., typing 'SO-2026' matches every order in it
        DocNum: { field: 'Series', type: 'enum', options: series.map((s) => ({ value: s.Series, label: s.Name })) },
        CardCode: { field: 'CardCode', type: 'text' },
        CardName: { field: 'CardName', type: 'text' },
        //* cancelled ones are closed in sap too, the row label tells them apart
        Status: {
          field: 'DocumentStatus',
          type: 'enum',
          options: [
            { value: 'bost_Open', label: 'Open' },
            { value: 'bost_Close', label: 'Closed' }
          ]
        },
        SalesEmployeeName: {
          field: 'SalesPersonCode',
          type: 'enum',
          options: salesPersons.map((s) => ({ value: s.SalesEmployeeCode, label: s.SalesEmployeeName }))
        }
      },
      sortFields: {
        DocNum: 'DocNum',
        CardCode: 'CardCode',
        CardName: 'CardName',
        DocDate: 'DocDate',
        DocDueDate: 'DocDueDate',
        DocTotal: 'DocTotal'
      }
    }

    //* the global search is built here so the no. matches can join its or-group
    const term = params.globalFilter?.trim()

    const isNumberOnly = isDocNoNumberOnly(term)
    const searchConfig = isNumberOnly ? { ...config, globalColumns: config.globalColumns.filter((id) => id !== 'DocNum') } : config
    const globalClause = term ? buildSapFilter({ globalFilter: term, columnFilters: [] }, searchConfig) : undefined
    const docNoClauses = buildDocNoClauses(term, series)
    const searchClause = docNoClauses.length > 0 ? `(${[globalClause, ...docNoClauses].filter(Boolean).join(' or ')})` : globalClause

    const { $top, $skip, ...query } = buildSapTableQuery({ ...params, globalFilter: undefined }, config)
    const $filter = [searchClause, query.$filter].filter(Boolean).join(' and ') || undefined
    const listQuery = { ...query, $filter, $select: ORDER_LIST_SELECT, $orderby: query.$orderby ?? 'DocEntry desc' }

    const listRequest = params.isExport
      ? sapFetchAll(dbCode, 'orders.list', { query: listQuery })
      : sapFetch(dbCode, 'orders.list', { query: { ...listQuery, $top, $skip } }).then((r) => (r.ok ? { ...r, data: r.data.value } : r))

    const [list, count] = await Promise.all([listRequest, sapFetch(dbCode, 'orders.count', { query: { $filter } })])

    if (!list.ok) throw new Error(list.message)

    const salesNames = new Map(salesPersons.map((s) => [s.SalesEmployeeCode, s.SalesEmployeeName]))
    const seriesNames = new Map(series.map((s) => [s.Series, s.Name]))

    const data: SalesOrderRow[] = list.data.map((row) => ({
      ...row,
      DocNo: formatDocNo(seriesNames.get(row.Series), row.DocNum),
      SalesEmployeeName:
        row.SalesPersonCode !== null && row.SalesPersonCode !== undefined ? (salesNames.get(row.SalesPersonCode) ?? null) : null
    }))

    return { data, rowCount: count.ok ? Number(count.data) : data.length, error: null as string | null }
  } catch (err: any) {
    logger.error(err, '[GET_DATA_TABLE_SALES_ORDERS_ERROR]:')
    return { data: [] as SalesOrderRow[], rowCount: 0, error: err instanceof Error ? err.message : 'Could not load sales orders from SAP.' }
  }
}

export const getDataTableSalesOrdersSvrClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(salesOrderTableParamsSchema)
  .action(async ({ ctx, parsedInput }) => {
    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.SALES_ORDERS)) {
      return { data: [] as SalesOrderRow[], rowCount: 0, error: 'You are not allowed to do this!' }
    }
    return getDataTableSalesOrdersSvr(ctx.dbCode, parsedInput)
  })

//* the copied quotation must still be open, for the same bp, with every base line open
async function checkCopyBase(dbCode: string, form: SalesOrderForm, actionTag: string) {
  const baseLines = form.rows.flatMap((row) => (row.kind === 'line' && row.LineNum === null && row.BaseEntry ? [row] : []))
  if (baseLines.length === 0) return null

  const stale = { status: 409, error: true, message: STALE_COPY_MESSAGE, action: actionTag }
  const entries = [...new Set(baseLines.map((row) => row.BaseEntry as number))]
  if (entries.length > 1 || baseLines.some((row) => row.BaseType !== Number(QUOTATION_OBJECT_CODE))) return stale

  const quotation = await sapFetch(dbCode, 'quotations.get', { params: { docEntry: entries[0] } })
  if (!quotation.ok) return toSapFailure(quotation, actionTag)

  if (!isDocumentOpen(quotation.data) || quotation.data.CardCode !== form.CardCode) return stale

  const openLines = new Set(quotation.data.DocumentLines.filter((line) => line.LineStatus !== 'bost_Close').map((line) => line.LineNum))
  if (baseLines.some((row) => !openLines.has(row.BaseLine ?? undefined))) return stale

  return null
}

export const upsertSalesOrder = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(salesOrderFormSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { dbCode, ability } = ctx
    const actionTag = 'UPSERT_SALES_ORDER'
    const isCreate = !parsedInput.DocEntry

    const requiredAction = isCreate ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT

    if (!ability?.can(requiredAction, PERMISSIONS_CODES.SALES_ORDERS)) {
      return { status: 403, error: true, message: 'You are not allowed to do this!', action: actionTag }
    }

    try {
      //* an admin picks any owner, everyone else gets their own employee on create and keeps the owner on edit
      const isAdmin = ctx.roleKey === SUPER_USER_ROLE_KEY
      const form =
        isAdmin || !isCreate ? parsedInput : { ...parsedInput, DocumentsOwner: (await getCurrentOwner(dbCode, ctx.userCode)).EmployeeID }

      //* only a service line's amount depends on it, an item line sends its price in the document currency
      const isCurrencyNeeded = form.DocType === 'dDocument_Service' && !!form.DocCurrency
      const { localCurrency } = isCurrencyNeeded ? await getCompanyCurrencies(dbCode) : { localCurrency: null }

      if (isCurrencyNeeded && !localCurrency) {
        return { status: 502, error: true, message: 'Could not read the company currency from SAP. Please try again.', action: actionTag }
      }

      const body = toSalesOrderBody(form, isCreate, isAdmin || isCreate, localCurrency)

      //* update sales order
      if (!isCreate) {
        const docEntry = parsedInput.DocEntry as number
        //! no $select, its lines are needed for the delivery and tax code checks
        const existing = await sapFetch(dbCode, 'orders.get', { params: { docEntry } })

        if (!existing.ok) return toSapFailure(existing, actionTag)

        if (!isDocumentOpen(existing.data)) {
          return { status: 400, error: true, message: 'Only open orders can be edited.', action: actionTag }
        }

        const savedLines = existing.data.DocumentLines ?? []

        const lineMessage = checkOrderLineRules(form.rows as DocumentRow[], savedLines, form.DocType === 'dDocument_Service')
        if (lineMessage) return { status: 400, error: true, message: lineMessage, action: actionTag }

        const vatMessage = await checkInactiveVatGroups(dbCode, form.rows, savedLines)
        if (vatMessage) return { status: 400, error: true, message: vatMessage, action: actionTag }

        const result = await sapFetch(dbCode, 'orders.update', { params: { docEntry }, body })

        if (!result.ok) return toSapFailure(result, actionTag)

        return { status: 200, error: false, message: 'Sales order updated successfully!', data: { salesOrder: { DocEntry: docEntry } }, action: actionTag } // prettier-ignore
      }

      const copyFailure = await checkCopyBase(dbCode, form, actionTag)
      if (copyFailure) return copyFailure

      const bpFailure = await checkBpActive(dbCode, form.CardCode, form.DocDate, actionTag)
      if (bpFailure) return bpFailure

      const vatMessage = await checkInactiveVatGroups(dbCode, form.rows, [])
      if (vatMessage) return { status: 400, error: true, message: vatMessage, action: actionTag }

      //* sap numbers it from the default order series
      const series = await sapFetch(dbCode, 'series.default', { body: { DocumentTypeParams: { Document: ORDER_OBJECT_CODE } } })

      if (!series.ok) return toSapFailure(series, actionTag)

      //! a manual series needs a typed number, which this form never sends
      if (series.data.IsManual === 'tYES') {
        return { status: 400, error: true, message: 'The default SAP numbering series for Sales Orders is manual. Set an automatic default series in SAP.', action: actionTag } // prettier-ignore
      }

      const result = await sapFetch(dbCode, 'orders.create', { body: { ...withoutNulls(body), Series: series.data.Series } })

      if (!result.ok) return toSapFailure(result, actionTag)

      return { status: 200, error: false, message: 'Sales order created successfully!', data: { salesOrder: { DocEntry: result.data.DocEntry } }, action: actionTag } // prettier-ignore
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)

      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })
