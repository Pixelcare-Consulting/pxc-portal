import 'server-only'

import { sapFetch } from '@/lib/sap/service-layer'
import { withoutNulls } from '@/lib/sap/utils'
import { BP_OBJECT_CODE, BP_SUB_TYPES } from '@/constants/business-partner'
import { SapBusinessPartnerBody, SapCardType } from '@/types/sap'

export type SapCreateFailure = { ok: false; status: number; code: string; message: string }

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

  if (!result.ok) return result

  return { ok: true, cardCode: result.data.CardCode }
}
