import 'server-only'

import { logger } from '@/lib/logger'
import { sapFetch } from '@/lib/sap/service-layer'
import { withoutNulls } from '@/lib/sap/utils'
import { BP_OBJECT_CODE, BP_SUB_TYPES } from '@/constants/business-partner'
import { SapBusinessPartnerBody, SapCardType } from '@/types/sap'

export type SapCreateFailure = { ok: false; status: number; code: string; message: string }

//* a failed sap call inside a transaction, thrown so prisma rolls back
export class SapCallError extends Error {}

//* a name-only lead, enough to quote it
export function createSapLead(dbCode: string, name: string) {
  return createBusinessPartnerInSap(dbCode, { CardType: 'cLid', CardName: name })
}

//* removes a sap lead whose portal save failed, false when it is still in sap
export async function undoSapLead(dbCode: string, cardCode: string, actionTag: string) {
  const undo = await sapFetch(dbCode, 'bp.delete', { params: { cardCode } })

  if (!undo.ok) logger.error({ cardCode, message: undo.message }, `[${actionTag}_SAP_UNDO_ERROR]:`)

  return undo.ok
}

//* kept out of 'use server' files, so it is never a public endpoint
//* sap numbers the bp from the default series of its type
export async function createBusinessPartnerInSap(
  dbCode: string,
  body: SapBusinessPartnerBody & { CardType: SapCardType }
): Promise<{ ok: true; cardCode: string } | SapCreateFailure> {
  const series = await sapFetch(dbCode, 'series.default', {
    body: { DocumentTypeParams: { Document: BP_OBJECT_CODE, DocumentSubType: BP_SUB_TYPES[body.CardType] } }
  })

  if (!series.ok) return series

  //! a manual series needs a typed code, which we never send
  if (series.data.IsManual === 'tYES') {
    return {
      ok: false,
      status: 400,
      code: 'SAP_MANUAL_SERIES',
      message: 'The default SAP numbering series for this BP Type is manual. Set an automatic default series in SAP.'
    }
  }

  const result = await sapFetch(dbCode, 'bp.create', { body: { ...withoutNulls(body), Series: series.data.Series } })

  //! no answer does not mean no bp, a blind retry could create a second one
  if (!result.ok && result.status === 0) {
    const message = `SAP did not answer, so "${body.CardName}" may already be there. Check SAP before trying again.`
    return { ...result, message }
  }

  if (!result.ok) return result

  return { ok: true, cardCode: result.data.CardCode }
}
