import { REPORT_CONNECTION_NAMES, REPORT_CONNECTIONS, ReportConnectionName } from '@/constants/report'

//* the request stimulsoft sends to its data adapter
export type StiCommand = { command: string; database?: string; connectionString?: string; [key: string]: unknown }

type ResolvedConnection = { ok: true; connectionString: string } | { ok: false; notice: string }

//* swaps letters 13 places, the adapter's own light encoding on top of base64
function rot13(value: string) {
  return value.replace(/[A-Za-z]/g, (c) => String.fromCharCode(c.charCodeAt(0) + (c.toUpperCase() <= 'M' ? 13 : -13)))
}

//* same as the adapter's getCommand, a body not starting with { is rot13 over base64, null when it can't be read
export function decodeStiCommand(body: string): { command: StiCommand; isEncoded: boolean } | null {
  const isEncoded = !body.trimStart().startsWith('{')
  const json = isEncoded ? Buffer.from(rot13(body), 'base64').toString('utf8') : body

  try {
    return { command: JSON.parse(json) as StiCommand, isEncoded }
  } catch {
    return null
  }
}

//* same as the adapter's getResponse, answers in the way the request came in
export function encodeStiResponse(result: object, isEncoded: boolean): string {
  const json = JSON.stringify(result)
  return isEncoded ? rot13(Buffer.from(json).toString('base64')) : json
}

//* drops any database part, then adds the given one
export function withDatabase(connectionString: string, dbCode: string): string {
  const parts = connectionString
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part && !/^(database|initial catalog)\s*=/i.test(part))

  return [...parts, `Database=${dbCode}`].join(';')
}

//* SAP, PORTAL and HR becomes "SAP, PORTAL or HR"
function listNames(names: string[]) {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : (names[0] ?? '')
}

//* turns the name saved in the report into the real connection string
export function resolveReportConnection(command: StiCommand, dbCode: string | null): ResolvedConnection {
  const name = (command.connectionString ?? '').trim().toUpperCase() as ReportConnectionName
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

//* adapter errors can name the server or echo the login, strip both
export function sanitizeNotice(notice: string): string {
  return notice
    .replace(/(server|data source|user id|uid|user|pwd|password)\s*=\s*[^;]*/gi, '$1=***')
    .replace(/\b\d{1,3}(\.\d{1,3}){3}(:\d+)?\b/g, '***')
    .replace(/\b[\w-]+(\.[\w-]+)+:\d+\b/g, '***')
    .replace(/\b[\w-]+(\.[\w-]+){2,}\b/g, '***')
}

//! SAP's own procedures return unnamed columns, stimulsoft's schema load crashes on a null column name
export function dropUnnamedProcedureColumns(command: StiCommand, result: any) {
  const queryString = typeof command.queryString === 'string' ? command.queryString : ''
  if (!queryString.includes('dm_exec_describe_first_result_set_for_object') || !Array.isArray(result?.rows)) return result

  const nameIndex = result.columns?.indexOf('NAME') ?? -1
  if (nameIndex < 0) return result

  return { ...result, rows: result.rows.filter((row: unknown[]) => row[nameIndex] != null && row[nameIndex] !== '') }
}
