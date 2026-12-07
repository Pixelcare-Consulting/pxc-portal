'use server'

import { z } from 'zod'
import { format } from 'date-fns'

import db from '@/lib/db'
import { action, authenticationMiddleware, tenantMiddleware } from '@/lib/safe-action'
import { logger } from '@/lib/logger'
import { sapFetch, sapFetchAll, sapFetchLookup } from '@/lib/sap/service-layer'
import { sapString } from '@/lib/sap/endpoints'
import { buildSapFilter, buildSapTableQuery, SapTableConfig } from '@/lib/sap/odata'
import { toSapFailure, withoutNulls } from '@/lib/sap/utils'
import { toSalesQuotationBody } from '@/lib/sales-quotation'
import { BpStatusFields, getBpStatus } from '@/lib/business-partner'
import { DataTableParams, dataTableParamsSchema } from '@/schema/data-table'
import {
  ItemDefaultsParams,
  SalesQuotationForm,
  SalesQuotationTableParams,
  currencyRatesParamsSchema,
  itemDefaultsParamsSchema,
  quotationBpPickerParamsSchema,
  itemPickerParamsSchema,
  salesQuotationDocEntrySchema,
  salesQuotationFormSchema,
  salesQuotationTableParamsSchema
} from '@/schema/sales-quotation'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { QUOTATION_OBJECT_CODE, formatQuotationNo, isQuotationEditable } from '@/constants/sales-quotation'
import { AppAbility } from '@/lib/rbac'
import { SUPER_USER_ROLE_KEY } from '@/constants/role'
import {
  SapBPAddress,
  SapBusinessPartner,
  SapContactEmployee,
  SapCurrency,
  SapDocumentLine,
  SapGLAccount,
  SapItem,
  SapQuotation,
  SapSalesPerson,
  SapVatGroup
} from '@/types/sap'

//* only the columns the list shows
const QUOTATION_LIST_SELECT =
  'DocEntry,DocNum,Series,CardCode,CardName,DocDate,DocDueDate,DocumentStatus,Cancelled,SalesPersonCode,DocCurrency,DocRate,DocTotal,DocTotalFc'

//* sap leads can be quoted too, they convert to customers later
//* inactive ones are listed with their status but cannot be picked, sap would save the quotation as a draft
const QUOTATION_BP_BASE_FILTER = "(CardType eq 'cCustomer' or CardType eq 'cLid')"

//* the flags, dates and remarks behind sap's active, inactive and advanced status
const BP_STATUS_SELECT = 'Valid,Frozen,ValidFrom,ValidTo,ValidRemarks,FrozenFrom,FrozenTo,FrozenRemarks'
const SALES_ITEM_BASE_FILTER = "SalesItem eq 'tYES' and Valid eq 'tYES' and Frozen eq 'tNO'"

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

export type QuotationBpPickerRow = Pick<SapBusinessPartner, 'CardCode' | 'CardName' | 'CardType' | 'Currency'> & BpStatusFields
export type ItemPickerRow = Pick<SapItem, 'ItemCode' | 'ItemName'>

export type SalesQuotationLookups = {
  currencies: SapCurrency[]
  salesPersons: SapSalesPerson[]
  vatGroups: SapVatGroup[]
  localCurrency: string | null
  systemCurrency: string | null
  series: QuotationSeries[]
}

export type BpDefaults = {
  CardCode: string
  CardName: string
  Currency: string | null
  SalesPersonCode: number | null
  ContactPerson: string | null
  BilltoDefault: string | null
  PriceListNum: number | null
  contacts: SapContactEmployee[]
  billTo: SapBPAddress[]
  status: BpStatusFields
}

export type QuotationOwner = { EmployeeID: number | null; name: string }

export type QuotationSeries = { Series: number; Name: string }

function canWriteQuotation(ability?: AppAbility | null) {
  return (
    !!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.CREATE, PERMISSIONS_CODES.SALES_QUOTATIONS) ||
    !!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.EDIT, PERMISSIONS_CODES.SALES_QUOTATIONS)
  )
}

//* the company's local and system currency, null when sap does not say
async function getCompanyCurrencies(dbCode: string) {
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
    if (!canWriteQuotation(ctx.ability)) return { data: [] as SapGLAccount[], rowCount: 0, error: 'You are not allowed to do this!' }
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

//* every quotation numbering series, its name goes before the number, e.g. SQ-2026 - 25
export async function getQuotationSeries(dbCode: string): Promise<QuotationSeries[]> {
  const result = await sapFetch(dbCode, 'series.list', { body: { DocumentTypeParams: { Document: QUOTATION_OBJECT_CODE } } })

  if (!result.ok) {
    logger.error({ code: result.code, status: result.status }, `[GET_QUOTATION_SERIES_ERROR]: ${result.message}`)
    return []
  }

  return result.data.value.map(({ Series, Name }) => ({ Series, Name }))
}

export async function getQuotationSeriesName(dbCode: string | null, series?: number | null) {
  if (!dbCode || !series) return null
  return (await getQuotationSeries(dbCode)).find((s) => s.Series === series)?.Name ?? null
}

//* spaces, dashes and case are ignored when matching a no.
const toNoKey = (value: string) => value.toLowerCase().replace(/[\s\-_/.]/g, '')

//* extra matches for the no. column, or-ed into the normal search so other columns still match
//* a number matches the doc number, a series name from sap followed by a number matches that series and number
function buildDocNoClauses(term: string | undefined, series: QuotationSeries[]) {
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

    //! a plain number skips the series name match, '25' would otherwise pull in every quotation of a series like SQ-2025
    const isNumberOnly = !!term && /^\d+$/.test(toNoKey(term))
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
      DocNo: formatQuotationNo(seriesNames.get(row.Series), row.DocNum),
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

export async function getDataTableQuotationBpsSvr(dbCode: string, params: DataTableParams) {
  try {
    const config: SapTableConfig = {
      globalColumns: ['CardCode', 'CardName'],
      matchNothing: "CardCode eq ''",
      columns: { CardCode: { field: 'CardCode', type: 'text' }, CardName: { field: 'CardName', type: 'text' } },
      sortFields: { CardCode: 'CardCode', CardName: 'CardName' }
    }

    const { $top, $skip, ...query } = buildSapTableQuery({ ...params, isExport: false }, config)
    const $filter = query.$filter ? `${QUOTATION_BP_BASE_FILTER} and (${query.$filter})` : QUOTATION_BP_BASE_FILTER

    const [list, count] = await Promise.all([
      sapFetch(dbCode, 'bp.list', { query: { ...query, $filter, $select: `CardCode,CardName,CardType,Currency,${BP_STATUS_SELECT}`, $orderby: query.$orderby ?? 'CardCode', $top, $skip } }), // prettier-ignore
      sapFetch(dbCode, 'bp.count', { query: { $filter } })
    ])

    if (!list.ok) throw new Error(list.message)

    const data: QuotationBpPickerRow[] = list.data.value
    return { data, rowCount: count.ok ? Number(count.data) : data.length, error: null as string | null }
  } catch (err: any) {
    logger.error(err, '[GET_DATA_TABLE_CUSTOMERS_ERROR]:')
    return {
      data: [] as QuotationBpPickerRow[],
      rowCount: 0,
      error: err instanceof Error ? err.message : 'Could not load business partners from SAP.'
    }
  }
}

export const getDataTableQuotationBpsSvrClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(quotationBpPickerParamsSchema)
  .action(async ({ ctx, parsedInput }) => {
    if (!canWriteQuotation(ctx.ability))
      return { data: [] as QuotationBpPickerRow[], rowCount: 0, error: 'You are not allowed to do this!' }
    return getDataTableQuotationBpsSvr(ctx.dbCode, parsedInput)
  })

export async function getDataTableSalesItemsSvr(dbCode: string, params: DataTableParams) {
  try {
    const config: SapTableConfig = {
      globalColumns: ['ItemCode', 'ItemName'],
      matchNothing: "ItemCode eq ''",
      columns: { ItemCode: { field: 'ItemCode', type: 'text' }, ItemName: { field: 'ItemName', type: 'text' } },
      sortFields: { ItemCode: 'ItemCode', ItemName: 'ItemName' }
    }

    const { $top, $skip, ...query } = buildSapTableQuery({ ...params, isExport: false }, config)
    const $filter = query.$filter ? `${SALES_ITEM_BASE_FILTER} and (${query.$filter})` : SALES_ITEM_BASE_FILTER

    const [list, count] = await Promise.all([
      sapFetch(dbCode, 'items.list', { query: { ...query, $filter, $select: 'ItemCode,ItemName', $orderby: query.$orderby ?? 'ItemCode', $top, $skip } }), // prettier-ignore
      sapFetch(dbCode, 'items.count', { query: { $filter } })
    ])

    if (!list.ok) throw new Error(list.message)

    const data: ItemPickerRow[] = list.data.value
    return { data, rowCount: count.ok ? Number(count.data) : data.length, error: null as string | null }
  } catch (err: any) {
    logger.error(err, '[GET_DATA_TABLE_SALES_ITEMS_ERROR]:')
    return { data: [] as ItemPickerRow[], rowCount: 0, error: err instanceof Error ? err.message : 'Could not load items from SAP.' }
  }
}

export const getDataTableSalesItemsSvrClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(itemPickerParamsSchema)
  .action(async ({ ctx, parsedInput }) => {
    if (!canWriteQuotation(ctx.ability)) return { data: [] as ItemPickerRow[], rowCount: 0, error: 'You are not allowed to do this!' }
    return getDataTableSalesItemsSvr(ctx.dbCode, parsedInput)
  })

//* what the form fills in when a bp is picked or loaded
export async function getBpDefaults(dbCode: string | null, cardCode?: string | null): Promise<BpDefaults | null> {
  if (!dbCode || !cardCode) return null

  const result = await sapFetch(dbCode, 'bp.get', {
    params: { cardCode },
    query: {
      $select: `CardCode,CardName,Currency,SalesPersonCode,ContactPerson,BilltoDefault,PriceListNum,BPAddresses,ContactEmployees,${BP_STATUS_SELECT}`
    }
  })

  if (!result.ok) {
    logger.error({ cardCode, code: result.code, status: result.status }, `[GET_CUSTOMER_DEFAULTS_ERROR]: ${result.message}`)
    return null
  }

  const bp = result.data

  return {
    CardCode: bp.CardCode,
    CardName: bp.CardName,
    Currency: bp.Currency ?? null,
    SalesPersonCode: bp.SalesPersonCode ?? null,
    ContactPerson: bp.ContactPerson ?? null,
    BilltoDefault: bp.BilltoDefault ?? null,
    PriceListNum: bp.PriceListNum ?? null,
    contacts: bp.ContactEmployees ?? [],
    billTo: (bp.BPAddresses ?? []).filter((address) => address.AddressType === 'bo_BillTo'),
    status: {
      Valid: bp.Valid,
      Frozen: bp.Frozen,
      ValidFrom: bp.ValidFrom ?? null,
      ValidTo: bp.ValidTo ?? null,
      ValidRemarks: bp.ValidRemarks ?? null,
      FrozenFrom: bp.FrozenFrom ?? null,
      FrozenTo: bp.FrozenTo ?? null,
      FrozenRemarks: bp.FrozenRemarks ?? null
    }
  }
}

export const getBpDefaultsClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(z.object({ cardCode: z.string().trim().min(1) }))
  .action(async ({ ctx, parsedInput }) => getBpDefaults(ctx.dbCode, parsedInput.cardCode))

//* name, tax code and the price from the bp's price list, else list 1
//* name and tax code from the item, price from sap's own pricing for the customer, quantity and date
export async function getItemDefaults(dbCode: string, input: ItemDefaultsParams) {
  const { itemCode, cardCode, quantity, date } = input

  const [item, price] = await Promise.all([
    sapFetch(dbCode, 'items.get', { params: { itemCode }, query: { $select: 'ItemCode,ItemName,SalesVATGroup' } }),
    cardCode
      ? sapFetch(dbCode, 'items.price', {
          body: { ItemPriceParams: { CardCode: cardCode, ItemCode: itemCode, UoMQuantity: quantity, Date: date } }
        })
      : null
  ])

  if (!item.ok) {
    logger.error({ itemCode, code: item.code, status: item.status }, `[GET_ITEM_DEFAULTS_ERROR]: ${item.message}`)
    return null
  }

  //* a failed price still fills in the item, the user types the price
  if (price && !price.ok) {
    logger.error({ itemCode, cardCode, code: price.code, status: price.status }, `[GET_ITEM_PRICE_ERROR]: ${price.message}`)
  }

  const priced = price?.ok ? price.data : null

  return {
    ItemCode: item.data.ItemCode,
    ItemName: item.data.ItemName,
    SalesVATGroup: item.data.SalesVATGroup ?? null,
    UnitPrice: priced?.Price ?? 0,
    Currency: priced?.Currency || null, //* blank means sap has no price
    DiscountPercent: priced?.Discount ?? 0
  }
}

export const getItemDefaultsClient = action
  .use(authenticationMiddleware)
  .use(tenantMiddleware)
  .inputSchema(itemDefaultsParamsSchema)
  .action(async ({ ctx, parsedInput }) => getItemDefaults(ctx.dbCode, parsedInput))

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
async function checkInactiveVatGroups(dbCode: string, rows: SalesQuotationForm['rows'], savedLines: SapDocumentLine[]) {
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

        if (!isQuotationEditable(existing.data)) {
          return { status: 400, error: true, message: 'Only open quotations can be edited.', action: actionTag }
        }

        const vatMessage = await checkInactiveVatGroups(dbCode, form.rows, existing.data.DocumentLines ?? [])
        if (vatMessage) return { status: 400, error: true, message: vatMessage, action: actionTag }

        const result = await sapFetch(dbCode, 'quotations.update', { params: { docEntry }, body })

        if (!result.ok) return toSapFailure(result, actionTag)

        return { status: 200, error: false, message: 'Sales quotation updated successfully!', data: { salesQuotation: { DocEntry: docEntry } }, action: actionTag } // prettier-ignore
      }

      //! sap saves a quotation for an inactive bp as a draft, so a new one needs an active bp
      const bpResult = await sapFetch(dbCode, 'bp.get', {
        params: { cardCode: form.CardCode },
        query: { $select: `CardCode,${BP_STATUS_SELECT}` }
      })
      if (!bpResult.ok) return toSapFailure(bpResult, actionTag)

      if (!getBpStatus(bpResult.data, format(form.DocDate, 'yyyy-MM-dd')).isActive) {
        return { status: 400, error: true, message: `Business partner ${form.CardCode} is inactive in SAP on the posting date. Pick an active one.`, action: actionTag } // prettier-ignore
      }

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
