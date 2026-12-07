# Report data connections

A report never holds a real connection string. Its author types the name `SAP` or `PORTAL`, and the server swaps that name for the string in `.env`. For `SAP` the server also picks the database of the company the user has selected. The browser sends every data request to `POST /api/reports/data`, never to the Stimulsoft adapter, so passwords stay on the server.

```text
Stimulsoft in the browser         Next.js server                          Stimulsoft adapter      Database
report says "SAP"   ── POST ──▶  /api/reports/data
                                   1. check the session
                                   2. decode the command
                                   3. "SAP" becomes REPORT_CONNECTION_SAP
                                      plus Database=<session dbCode>
                                   4. forward ─────────────────────────▶  runs the query ──────▶  MS SQL or Postgres
                                   5. clean the result and notice  ◀────  rows or a notice
          ◀──── reply ────────────
```

## Settings

Three server-only variables in `.env`. None of them has the `NEXT_PUBLIC_` prefix, so none reaches the browser.

```bash
REPORT_CONNECTION_SAP=Data Source=...;User ID=...;Password=...   # no Database part, the proxy adds it
REPORT_CONNECTION_PORTAL=Host=...;Database=pxc-portal;...
REPORT_ADAPTER_URL=http://localhost:9616
```

[constants/report.ts](../constants/report.ts) holds two lists. `REPORT_DATABASES` is the database types the adapter supports. `REPORT_CONNECTIONS` is the names a report may use, each with its database type, the variable that holds its string, and whether it follows the selected company.

```ts
//! database types the adapter supports, the designer offers only these, each matches a stimulsoft serviceName
export const REPORT_DATABASES = {
  MS_SQL: 'MS SQL',
  POSTGRESQL: 'PostgreSQL'
} as const

//* report connection names, isPerCompany adds the session dbCode as the database
export const REPORT_CONNECTIONS = {
  SAP: { database: REPORT_DATABASES.MS_SQL, env: 'REPORT_CONNECTION_SAP', isPerCompany: true },
  PORTAL: { database: REPORT_DATABASES.POSTGRESQL, env: 'REPORT_CONNECTION_PORTAL', isPerCompany: false }
} as const satisfies Record<string, { database: ReportDatabase; env: string; isPerCompany: boolean }>

export const REPORT_DB_CODE_PARAM = 'DbCode'
export const REPORT_DATA_ROUTE = '/api/reports/data'
```

### Adding a connection

Add an entry to `REPORT_CONNECTIONS` and its string to `.env`, plus the empty key in `.env.example`:

```ts
HR: { database: REPORT_DATABASES.POSTGRESQL, env: 'REPORT_CONNECTION_HR', isPerCompany: false }
```

```bash
REPORT_CONNECTION_HR=Host=...;Database=hr;...
```

Authors then type `HR`. The proxy, the type check and the "Use SAP, PORTAL or HR" notice pick it up with no other change.

Set `isPerCompany: true` only for a SAP server that holds one database per company. Its string then leaves out the database, and the proxy adds the selected one.

### Adding a database type

Add it to `REPORT_DATABASES`, spelled the same as its `serviceName` in Stimulsoft's `StiOptions.Services.databases`. The designer then offers it. Check first that the Stimulsoft adapter supports it, since only MS SQL and PostgreSQL are tested.

## Sending Stimulsoft to the proxy

`setupStimulsoft` in [lib/stimulsoft.ts](../lib/stimulsoft.ts) runs every time the designer or the viewer loads. The `WebServer.url` line is the one that matters. It makes Stimulsoft send connection tests, schema loads and queries to our route instead of to the adapter.

```ts
export async function setupStimulsoft(stimulsoft: any) {
  //* license key from the server
  const response = await getStimulsoftLicenseKeyClient()
  if (response?.data) stimulsoft.Base.StiLicense.key = response.data

  //! connection tests, schema loads and queries go to the proxy, never to the adapter
  stimulsoft.StiOptions.WebServer.url = REPORT_DATA_ROUTE

  //! stimulsoft prints adapter notices with console.error, next counts each as an issue, the error card shows them instead
  stimulsoft.System.StiError.consoleErrorLog = false
}
```

The designer also calls `limitDataSources`, which turns off every data source type not listed in `REPORT_DATABASES`.

## The proxy route

[app/api/reports/data/route.ts](../app/api/reports/data/route.ts) handles each request in five steps.

```ts
export async function POST(request: NextRequest) {
  //* signed in
  const currentUser = await getCurrentUserWithAbility()
  if (!currentUser?.ability) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })

  //* decode, stimulsoft may send rot13 over base64
  const decoded = decodeStiCommand(await request.text())
  if (!decoded) return NextResponse.json({ message: 'Invalid report request' }, { status: 400 })

  const { command, isEncoded } = decoded

  //* swap the name for the real connection string, GetSupportedAdapters only asks which database types the adapter supports
  if (command.command !== 'GetSupportedAdapters') {
    const resolved = resolveReportConnection(command, await getCurrentDbCode())
    if (!resolved.ok) return reply({ success: false, notice: resolved.notice })
    command.connectionString = resolved.connectionString
  }

  //* forward to the adapter
  const response = await fetch(process.env.REPORT_ADAPTER_URL, { method: 'POST', body: JSON.stringify(command) })

  //* clean the result
  const result = dropUnnamedProcedureColumns(command, JSON.parse(await response.text()))
  if (typeof result?.notice === 'string') result.notice = sanitizeNotice(result.notice)
  return reply(result)
}
```

A failure answers `200` with `{ success: false, notice }`. Stimulsoft reads a failed command from the body, not the status code. The viewer passes that notice to the error card.

`GetSupportedAdapters` skips the swap because it carries no connection string. Sent through `resolveReportConnection`, it would fail with "Use SAP or PORTAL".

## Name to connection string

`resolveReportConnection` in [lib/report-connection.ts](../lib/report-connection.ts) does the swap.

```ts
export function resolveReportConnection(command: StiCommand, dbCode: string | null) {
  const name = (command.connectionString ?? '').trim().toUpperCase()
  const connection = REPORT_CONNECTIONS[name]

  //! anything else could be a real connection string, never forward it
  if (!connection) return { ok: false, notice: `Use ${listNames(REPORT_CONNECTION_NAMES)} as the connection string.` }

  //* each name has one database type, a notice beats a driver error
  if (command.database !== connection.database) {
    return { ok: false, notice: `The ${name} connection must be set up as ${connection.database}.` }
  }

  const connectionString = process.env[connection.env]
  if (!connectionString) return { ok: false, notice: `The ${name} connection is not set up on the server.` }

  //* a fixed database uses its string as is
  if (!connection.isPerCompany) return { ok: true, connectionString }

  //* follows the company the user picked
  if (!dbCode) return { ok: false, notice: 'Select a SAP database first.' }

  //* the selected company wins over any database already in the string
  return { ok: true, connectionString: withDatabase(connectionString, dbCode) }
}
```

It refuses anything that is not a name in `REPORT_CONNECTIONS`, and the notice lists the names from that list. A report that holds a real connection string, typed by mistake or on purpose, never reaches the adapter.

It also checks the database type. `SAP` set up as a PostgreSQL source gets "The SAP connection must be set up as MS SQL." instead of a confusing driver error.

Only an `isPerCompany` connection gets the selected company. Today that is `SAP`.

`withDatabase` removes any `Database=` or `Initial Catalog=` part already in the string, then adds `Database=<dbCode>`. A stray database name in `.env` can't win over the selected company.

## Picking the company

`getCurrentDbCode` in [lib/sap/access.ts](../lib/sap/access.ts) reads the company from the server session. The company switcher in the header sets `session.dbCode`.

```ts
export async function getCurrentDbCode() {
  const session = await auth.api.getSession({ headers: await headers() })

  //! read from the session, never the request, set by the company switcher
  const dbCode = session?.session.dbCode
  if (!dbCode) return null

  //* the role must be given this database and it must be active
  const { isAllowed } = await getSapDatabaseAccess(dbCode, session.user?.roleCode)
  return isAllowed ? dbCode : null
}
```

The request body never names the company, so a user can't point a report at a database their role isn't given. An inactive database returns `null` the same way. One report and one query serve every company. Switching company changes the session, and the next query reads the other database.

## The `DbCode` variable

Both hooks, [use-report-designer.ts](../hooks/use-report-designer.ts) and [use-report-viewer.ts](../hooks/use-report-viewer.ts), fill the `DbCode` variable after loading the file:

```ts
if (data) nextReport.load(data)
applyReportParams(nextReport, { ...params, [REPORT_DB_CODE_PARAM]: dbCode ?? '' })
```

`applyReportParams` sets only variables the report declares. The company goes last so a module param can't replace it.

`DbCode` is for showing or using the company inside a report. It does not choose the database. The proxy does that from the session, so editing the variable in the designer reads nothing extra.

## Module variables

A module page passes its record to the report through variables. Two places set them.

`REPORT_MODULES` in [constants/report.ts](../constants/report.ts) lists the variables each module needs:

```ts
//* modules that open reports, and the variables each one fills in
export const REPORT_MODULES = {
  STANDALONE: { label: 'Standalone', params: [] },
  SALES_QUOTATION: { label: 'Sales Quotation', params: ['p_doc_entry'] }
} as const
```

The module's report tab fills in the values. For Sales Quotation that is [sales-quotation-report-tab.tsx](<../app/(protected)/sales-quotations/[code]/view/_components/tabs/sales-quotation-report-tab.tsx>):

```tsx
<ModuleReportContent
  moduleKey='SALES_QUOTATION'
  reports={reports}
  report={report}
  params={{ p_doc_entry: quotation.DocEntry }}
  dbCode={dbCode}
/>
```

`ModuleReportContent` adds `DbCode` last, so the report gets `{ p_doc_entry: 5, DbCode: 'PXC-DB_SG_TESTING' }`. The viewer hook sets each one with `applyReportParams`, and the report's SQL reads it as `fn_get_sales_quotation_header({p_doc_entry})`. Variables are named after the SQL function's parameters, `@p_doc_entry` here.

Before it runs a report, the viewer checks the report declares every variable in the module's `params`. A Sales Quotation report without `p_doc_entry` shows "This report is missing the p_doc_entry variable" instead of every quotation. A Standalone report needs none and gets only `DbCode`.

To add a variable, `CardCode` on Sales Quotation for example, add it to that module's `params` and pass it in the tab's `params`. Existing reports for that module then need the variable too, or the viewer refuses them.

To add a module, add a `REPORT_MODULES` entry. On the module's view page, call `useModuleReport(reports, isReportTab)`, put `ReportPicker` in the page header while the report tab is open, and render `ModuleReportContent` in the tab with its `moduleKey` and `params`. [view-sales-quotation.tsx](<../app/(protected)/sales-quotations/[code]/view/_components/view-sales-quotation.tsx>) is the example.

## Cleaning the result

Three steps protect the reply and the logs.

- `sanitizeNotice` replaces `server=`, `user id=`, `password=`, IP addresses and host names in an adapter error with `***`. A SQL error can't leak where the database lives or who logs in.
- `dropUnnamedProcedureColumns` removes unnamed result columns from the stored procedure schema reply. SAP procedures such as `SBO_SP_TransactionNotification` return them, and Stimulsoft's schema load crashed on a null column name.
- The error log writes only the message and the command name. The command holds the real connection string, so it never goes in a log.

## Writing a report

- Type `SAP` for an MS SQL source or `PORTAL` for a PostgreSQL source as the connection string. Nothing else works.
- Never name a database in SQL. Write `FROM OQUT`, not `FROM [PXC-DB_PH_TESTING]..OQUT`, or the report reads that one company no matter which is selected.
- A module report declares the module's variables, `p_doc_entry` on Sales Quotation for example, and filters on them with `WHERE DocEntry = {p_doc_entry}`. The viewer refuses a report that lacks them, since it would show every record.

## Before production

**`REPORT_CONNECTION_PORTAL` needs a read-only database user.** The login used in development can read every table, including `Account` with its password hashes and `AuthSession`. Give the report user `SELECT` only, and no access to those two tables.

**Keep the adapter off the internet.** Only the Next.js server should reach `REPORT_ADAPTER_URL`. Anyone who can reach the adapter directly can send it any connection string.

## Tested

Checked on the PXC PH (Testing) and PXC SG (Testing) companies:

- Test Connection, schema load and Retrieve Columns in the designer all went to `/api/reports/data`. The browser sent nothing to port 9616.
- The same `SAP` query read 67 rows from `PXC-DB_PH_TESTING`, then 12 rows from `PXC-DB_SG_TESTING` after switching company.
- A raw connection string, `SAP` set up as PostgreSQL, and broken SQL each got a notice. None reached the database.
- The SAP table list loads in the designer. It crashed before `dropUnnamedProcedureColumns`.
- A Sales Quotation report with `p_doc_entry` showed only that quotation, from the selected company.
- A `PORTAL` dashboard in the Report Viewer showed live rows from `SapDatabase`.
