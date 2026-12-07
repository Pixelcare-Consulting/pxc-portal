import { NextRequest, NextResponse } from 'next/server'

import { logger } from '@/lib/logger'
import { getCurrentDbCode } from '@/lib/sap/access'
import { getCurrentUserWithAbility } from '@/actions/user'
import {
  decodeStiCommand,
  dropUnnamedProcedureColumns,
  encodeStiResponse,
  resolveReportConnection,
  sanitizeNotice
} from '@/lib/report-connection'

//! stimulsoft data requests come here so the connection strings never reach the browser
export async function POST(request: NextRequest) {
  //* signed in
  const currentUser = await getCurrentUserWithAbility()

  if (!currentUser?.ability) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })

  //* decode, stimulsoft may send rot13 over base64
  const decoded = decodeStiCommand(await request.text())
  if (!decoded) return NextResponse.json({ message: 'Invalid report request' }, { status: 400 })

  const { command, isEncoded } = decoded

  //* stimulsoft reads a failed command from the body, so notices answer 200
  const reply = (result: object) => new NextResponse(encodeStiResponse(result, isEncoded), { headers: { 'Cache-Control': 'no-cache' } })

  //* swap the name for the real connection string, GetSupportedAdapters only asks which database types the adapter supports
  if (command.command !== 'GetSupportedAdapters') {
    const resolved = resolveReportConnection(command, await getCurrentDbCode())

    if (!resolved.ok) return reply({ success: false, notice: resolved.notice })

    command.connectionString = resolved.connectionString
  }

  //* forward to the adapter
  const adapterUrl = process.env.REPORT_ADAPTER_URL
  if (!adapterUrl) return reply({ success: false, notice: 'The report adapter is not set up on the server.' })

  try {
    const response = await fetch(adapterUrl, { method: 'POST', body: JSON.stringify(command), cache: 'no-store' })

    //* clean the result
    const result = dropUnnamedProcedureColumns(command, JSON.parse(await response.text()))

    if (typeof result?.notice === 'string') result.notice = sanitizeNotice(result.notice)

    return reply(result)
  } catch (err: any) {
    //! log the message only, the command holds the connection string
    logger.error({ message: err?.message, command: command.command }, '[REPORT_DATA_ERROR]:')
    return reply({ success: false, notice: 'Could not reach the report adapter. Please try again later.' })
  }
}
