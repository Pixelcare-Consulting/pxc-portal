'use server'

import db from '@/lib/db'
import { action, authenticationMiddleware, tenantMiddleware } from '@/lib/safe-action'
import { logger } from '@/lib/logger'
import { sapFetch, sapFetchAll, sapFetchLookup } from '@/lib/sap/service-layer'
import { sapString } from '@/lib/sap/endpoints'
import { buildSapFilter, buildSapTableQuery, SapTableConfig } from '@/lib/sap/odata'
import { toSapFailure, withoutNulls } from '@/lib/sap/utils'
import { toSalesQuotationBody } from '@/lib/sales-quotation'
import { DocumentRow, DocumentSeries, buildDocNoClauses, canWriteSalesDocument, isDocNoNumberOnly } from '@/lib/sales-document'
import { checkBpActive } from '@/actions/business-partner'
import { DataTableParams, dataTableParamsSchema } from '@/schema/data-table'
import {
  SalesQuotationTableParams,
  currencyRatesParamsSchema,
  salesQuotationDocEntrySchema,
  salesQuotationFormSchema,
  salesQuotationTableParamsSchema
} from '@/schema/sales-quotation'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { QUOTATION_OBJECT_CODE } from '@/constants/sales-quotation'
import { formatDocNo, isDocumentOpen } from '@/constants/sales-document'
import { SUPER_USER_ROLE_KEY } from '@/constants/role'
import { SapCurrency, SapDocumentLine, SapGLAccount, SapQuotation, SapSalesPerson, SapVatGroup } from '@/types/sap'

//* only the columns the list shows
const QUOTATION_LIST_SELECT =
  'DocEntry,DocNum,Series,CardCode,CardName,DocDate,DocDueDate,DocumentStatus,Cancelled,SalesPersonCode,DocCurrency,DocRate,DocTotal,DocTotalFc'

//* active account means postable in sap, title accounts are tNO, frozen ones are inactive
const GL_ACCOUNT_BASE_FILTER = "ActiveAccount eq 'tYES' and FrozenFor eq 'tNO'"

export type SalesQuotationRow = Pick<
  SapQuotation,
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

export type SalesQuotationLookups = {
  currencies: SapCurrency[]
  salesPersons: SapSalesPerson[]
  vatGroups: SapVatGroup[]
  localCurrency: string | null
  systemCurrency: string | null
  series: QuotationSeries[]
}

export type QuotationOwner = { EmployeeID: number | null; name: string }

export type QuotationSeries = DocumentSeries

//* the company's local and system currency, null when sap does not say
export async function getCompanyCurrencies(dbCode: string) {
  const result = await sapFetch(dbCode, 'company.adminInfo')

  if (!result.ok) {
    logger.error({ code: result.code, status: result.status }, `[GET_COMPANY_CURRENCIES_ERROR]: ${result.message}`)
    return { localCurrency: null, systemCurrency: null }
  }

  return { localCurrency: result.data?.LocalCurrency ?? null, systemCurrency: result.data?.SystemCurrency ?? null }
}

export async function getSalesQuotationLookups(dbCode: string): Promise<SalesQuotationLookups> {
  const [currencies, salesPersons, vatGroups, { localCurrency, systemCurrency }, series] = await Promise.all([
    sapFetchLookup(dbCode, 'currencies.list', { query: { $select: 'Code,Name', $orderby: 'Code' } }),
    sapFetchLookup(dbCode, 'salesPersons.list', { query: { $select: 'SalesEmployeeCode,SalesEmployeeName,Active', $orderby: 'SalesEmployeeName' } }), // prettier-ignore
    sapFetchLookup(dbCode, 'vatGroups.list', {
      query: { $select: 'Code,Name,Category,Inactive,VatGroups_Lines', $filter: "Category eq 'bovcOutputTax'", $orderby: 'Code' }
    }),
    getCompanyCurrencies(dbCode),
    getQuotationSeries(dbCode)
  ])

  return { currencies, salesPersons, vatGroups, localCurrency, systemCurrency, series }
}

export const getSalesQuotationLookupsClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .action(async ({ ctx }) => getSalesQuotationLookups(ctx.dbCode))

//* active postable accounts for the service line picker
export async function getDataTableGLAccountsSvr(dbCode: string, params: DataTableParams) {
  try {
    const config: SapTableConfig = {
      globalColumns: ['Code', 'Name'],
      matchNothing: "Code eq ''",
      columns: { Code: { field: 'Code', type: 'text' }, Name: { field: 'Name', type: 'text' } },
      sortFields: { Code: 'Code', Name: 'Name' }
    }

    const { $top, $skip, ...query } = buildSapTableQuery({ ...params, isExport: false }, config)
    const $filter = query.$filter ? `${GL_ACCOUNT_BASE_FILTER} and (${query.$filter})` : GL_ACCOUNT_BASE_FILTER

    const [list, count] = await Promise.all([
      sapFetch(dbCode, 'accounts.list', { query: { ...query, $filter, $select: 'Code,Name', $orderby: query.$orderby ?? 'Code', $top, $skip } }), // prettier-ignore
      sapFetch(dbCode, 'accounts.count', { query: { $filter } })
    ])

    if (!list.ok) throw new Error(list.message)

    const data: SapGLAccount[] = list.data.value
    return { data, rowCount: count.ok ? Number(count.data) : data.length, error: null as string | null }
  } catch (err: any) {
    logger.error(err, '[GET_DATA_TABLE_GL_ACCOUNTS_ERROR]:')
    return { data: [] as SapGLAccount[], rowCount: 0, error: err instanceof Error ? err.message : 'Could not load G/L accounts from SAP.' }
  }
}

export const getDataTableGLAccountsSvrClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(dataTableParamsSchema)
  .action(async ({ ctx, parsedInput }) => {
    if (!canWriteSalesDocument(ctx.ability)) return { data: [] as SapGLAccount[], rowCount: 0, error: 'You are not allowed to do this!' }
    return getDataTableGLAccountsSvr(ctx.dbCode, parsedInput)
  })

//* the page decides what a failure means, a 404 is a missing record
export async function getSalesQuotationByDocEntry(dbCode: string | null, docEntry?: number | null) {
  if (!dbCode || !docEntry) return null

  //! no $select, sap returns DocumentSpecialLines empty whenever the query selects fields
  const result = await sapFetch(dbCode, 'quotations.get', { params: { docEntry } })

  if (!result.ok) {
    logger.error({ docEntry, code: result.code, status: result.status }, `[GET_SALES_QUOTATION_BY_DOC_ENTRY_ERROR]: ${result.message}`)
  }

  return result
}

export const getSalesQuotationByDocEntryClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(salesQuotationDocEntrySchema)
  .action(async ({ ctx, parsedInput }) => getSalesQuotationByDocEntry(ctx.dbCode, parsedInput.docEntry))

//* every numbering series of a document type, its name goes before the number, e.g. SQ-2026 - 25
export async function getDocumentSeries(dbCode: string, objectCode: string): Promise<DocumentSeries[]> {
  const result = await sapFetch(dbCode, 'series.list', { body: { DocumentTypeParams: { Document: objectCode } } })

  if (!result.ok) {
    logger.error({ objectCode, code: result.code, status: result.status }, `[GET_DOCUMENT_SERIES_ERROR]: ${result.message}`)
    return []
  }

  return result.data.value.map(({ Series, Name }) => ({ Series, Name }))
}

export async function getQuotationSeries(dbCode: string): Promise<QuotationSeries[]> {
  return getDocumentSeries(dbCode, QUOTATION_OBJECT_CODE)
}

export async function getQuotationSeriesName(dbCode: string | null, series?: number | null) {
  if (!dbCode || !series) return null
  return (await getQuotationSeries(dbCode)).find((s) => s.Series === series)?.Name ?? null
}

const toEmployeeName = (e: { FirstName: string | null; LastName: string | null }) => [e.LastName, e.FirstName].filter(Boolean).join(', ')

//* the user's employee in this database, from their employee profile
export async function getCurrentOwner(dbCode: string | null, userCode?: number | null): Promise<QuotationOwner> {
  const none = { EmployeeID: null, name: '' }
  if (!dbCode || !userCode) return none

  try {
    const profile = await db.userEmployeeProfile.findUnique({
      where: { userCode_dbCode: { userCode, dbCode } },
      select: { employeeCode: true }
    })
    if (!profile?.employeeCode) return none

    const result = await sapFetch(dbCode, 'employees.list', {
      query: { $select: 'EmployeeID,FirstName,LastName', $filter: `EmployeeCode eq ${sapString(profile.employeeCode)}`, $top: 1 }
    })

    if (!result.ok) throw new Error(result.message)

    const employee = result.data.value[0]
    return employee ? { EmployeeID: employee.EmployeeID, name: toEmployeeName(employee) } : none
  } catch (err: any) {
    logger.error(err, '[GET_CURRENT_OWNER_ERROR]:')
    return none
  }
}

export async function getOwnerName(dbCode: string | null, employeeId?: number | null) {
  if (!dbCode || employeeId === null || employeeId === undefined) return ''

  const result = await sapFetch(dbCode, 'employees.list', {
    query: { $select: 'EmployeeID,FirstName,LastName', $filter: `EmployeeID eq ${Number(employeeId)}`, $top: 1 }
  })

  if (!result.ok) {
    logger.error({ employeeId, code: result.code }, `[GET_OWNER_NAME_ERROR]: ${result.message}`)
    return ''
  }

  const employee = result.data.value[0]
  return employee ? toEmployeeName(employee) : ''
}

export async function getDataTableSalesQuotationsSvr(dbCode: string, params: SalesQuotationTableParams) {
  try {
    const { salesPersons, series } = params.lookups

    const config: SapTableConfig = {
      globalColumns: ['DocNum', 'CardCode', 'CardName', 'SalesEmployeeName'],
      matchNothing: 'DocEntry eq -1', //* a doc entry is never negative
      columns: {
        //* the series part of the no., typing 'SQ-2026' matches every quotation in it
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
    const listQuery = { ...query, $filter, $select: QUOTATION_LIST_SELECT, $orderby: query.$orderby ?? 'DocEntry desc' }

    const listRequest = params.isExport
      ? sapFetchAll(dbCode, 'quotations.list', { query: listQuery })
      : sapFetch(dbCode, 'quotations.list', { query: { ...listQuery, $top, $skip } }).then((r) => (r.ok ? { ...r, data: r.data.value } : r))

    const [list, count] = await Promise.all([listRequest, sapFetch(dbCode, 'quotations.count', { query: { $filter } })])

    if (!list.ok) throw new Error(list.message)

    const salesNames = new Map(salesPersons.map((s) => [s.SalesEmployeeCode, s.SalesEmployeeName]))
    const seriesNames = new Map(series.map((s) => [s.Series, s.Name]))

    const data: SalesQuotationRow[] = list.data.map((row) => ({
      ...row,
      DocNo: formatDocNo(seriesNames.get(row.Series), row.DocNum),
      SalesEmployeeName:
        row.SalesPersonCode !== null && row.SalesPersonCode !== undefined ? (salesNames.get(row.SalesPersonCode) ?? null) : null
    }))

    return { data, rowCount: count.ok ? Number(count.data) : data.length, error: null as string | null }
  } catch (err: any) {
    logger.error(err, '[GET_DATA_TABLE_SALES_QUOTATIONS_ERROR]:')
    return {
      data: [] as SalesQuotationRow[],
      rowCount: 0,
      error: err instanceof Error ? err.message : 'Could not load sales quotations from SAP.'
    }
  }
}

export const getDataTableSalesQuotationsSvrClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(salesQuotationTableParamsSchema)
  .action(async ({ ctx, parsedInput }) => getDataTableSalesQuotationsSvr(ctx.dbCode, parsedInput))

//* local currency per one unit on the date, local is always 1, a code sap has no rate for goes to missing
export async function getCurrencyRates(dbCode: string, currencies: string[], date: string) {
  const { localCurrency } = await getCompanyCurrencies(dbCode)
  const codes = [...new Set(currencies.map((code) => code.trim()).filter(Boolean))]

  const rates: Record<string, number> = {}
  const missing: string[] = []

  await Promise.all(
    codes.map(async (code) => {
      if (code === localCurrency) {
        rates[code] = 1
        return
      }

      const result = await sapFetch(dbCode, 'currency.rate', { body: { Currency: code, Date: date } })

      if (result.ok && Number(result.data) > 0) rates[code] = Number(result.data)
      else missing.push(code)
    })
  )

  return { date, rates, missing: missing.toSorted() }
}

export const getCurrencyRatesClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(currencyRatesParamsSchema)
  .action(async ({ ctx, parsedInput }) => getCurrencyRates(ctx.dbCode, parsedInput.currencies, parsedInput.date))

//* sap rejects an inactive tax code on a new or changed line, a saved line may keep its own
export async function checkInactiveVatGroups(dbCode: string, rows: DocumentRow[], savedLines: SapDocumentLine[]) {
  const lines = rows.flatMap((row, i) => (row.kind === 'line' && row.VatGroup ? [{ row, no: i + 1 }] : []))
  if (lines.length === 0) return null

  const result = await sapFetch(dbCode, 'vatGroups.list', {
    query: { $select: 'Code', $filter: "Category eq 'bovcOutputTax' and Inactive eq 'tYES'" }
  })

  if (!result.ok) {
    logger.error({ code: result.code, status: result.status }, `[CHECK_INACTIVE_VAT_GROUPS_ERROR]: ${result.message}`)
    return null //* sap still rejects one on save
  }

  const inactive = new Set(result.data.value.map((v) => v.Code))
  const saved = new Map(savedLines.map((line) => [line.LineNum, line.VatGroup]))

  const bad = lines.filter(({ row }) => inactive.has(row.VatGroup) && (row.LineNum === null || saved.get(row.LineNum) !== row.VatGroup))
  if (bad.length === 0) return null

  const codes = [...new Set(bad.map(({ row }) => row.VatGroup))].join(', ')
  return `Tax code ${codes} is inactive in SAP. Pick another tax code on row ${bad.map(({ no }) => no).join(', ')}.`
}

export const upsertSalesQuotation = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(salesQuotationFormSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { dbCode, ability } = ctx
    const actionTag = 'UPSERT_SALES_QUOTATION'
    const isCreate = !parsedInput.DocEntry

    const requiredAction = isCreate ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT

    if (!ability?.can(requiredAction, PERMISSIONS_CODES.SALES_QUOTATIONS)) {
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

      const body = toSalesQuotationBody(form, isCreate, isAdmin || isCreate, localCurrency)

      //* update sales quotation
      if (!isCreate) {
        const docEntry = parsedInput.DocEntry as number
        //! no $select, its lines are needed for the tax code check
        const existing = await sapFetch(dbCode, 'quotations.get', { params: { docEntry } })

        if (!existing.ok) return toSapFailure(existing, actionTag)

        if (!isDocumentOpen(existing.data)) {
          return { status: 400, error: true, message: 'Only open quotations can be edited.', action: actionTag }
        }

        const vatMessage = await checkInactiveVatGroups(dbCode, form.rows, existing.data.DocumentLines ?? [])
        if (vatMessage) return { status: 400, error: true, message: vatMessage, action: actionTag }

        const result = await sapFetch(dbCode, 'quotations.update', { params: { docEntry }, body })

        if (!result.ok) return toSapFailure(result, actionTag)

        return { status: 200, error: false, message: 'Sales quotation updated successfully!', data: { salesQuotation: { DocEntry: docEntry } }, action: actionTag } // prettier-ignore
      }

      const bpFailure = await checkBpActive(dbCode, form.CardCode, form.DocDate, actionTag)
      if (bpFailure) return bpFailure

      const vatMessage = await checkInactiveVatGroups(dbCode, form.rows, [])
      if (vatMessage) return { status: 400, error: true, message: vatMessage, action: actionTag }

      //* sap numbers it from the default quotation series
      const series = await sapFetch(dbCode, 'series.default', { body: { DocumentTypeParams: { Document: QUOTATION_OBJECT_CODE } } })

      if (!series.ok) return toSapFailure(series, actionTag)

      //! a manual series needs a typed number, which this form never sends
      if (series.data.IsManual === 'tYES') {
        return { status: 400, error: true, message: 'The default SAP numbering series for Sales Quotations is manual. Set an automatic default series in SAP.', action: actionTag } // prettier-ignore
      }

      const result = await sapFetch(dbCode, 'quotations.create', { body: { ...withoutNulls(body), Series: series.data.Series } })

      if (!result.ok) return toSapFailure(result, actionTag)

      return { status: 200, error: false, message: 'Sales quotation created successfully!', data: { salesQuotation: { DocEntry: result.data.DocEntry } }, action: actionTag } // prettier-ignore
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)

      return { status: 500, error: true, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })
