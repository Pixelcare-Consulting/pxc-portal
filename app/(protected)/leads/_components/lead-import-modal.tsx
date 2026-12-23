'use client'

import { useAction } from 'next-safe-action/hooks'

import ImportModal from '@/components/import-modal'
import { importLeads } from '@/actions/lead'
import { IMPORT_TEMPLATE_PATHS, LEAD_IMPORT_BATCH_SIZE, LEAD_IMPORT_HEADERS } from '@/constants/import'

type LeadImportModalProps = {
  isOpen: boolean
  userCode: number | null
  dbCode: string | null
  isDefaultStageInSap: boolean
  onClose: () => void
  onImported: () => void
}

export default function LeadImportModal({ isOpen, userCode, dbCode, isDefaultStageInSap, onClose, onImported }: LeadImportModalProps) {
  const importLeadsAction = useAction(importLeads)

  return (
    <ImportModal
      isOpen={isOpen}
      userCode={userCode}
      title='Import Leads'
      description='Upload an .xlsx file using the template. Import only adds new leads, so a row whose Legacy ID already exists is rejected.'
      warning={
        isDefaultStageInSap
          ? 'The default stage creates a lead in SAP, so every row with a blank Stage Code is created there too.'
          : undefined
      }
      //* leads belong to one company, so does the saved result
      moduleName={`leads:${dbCode}`}
      entityName='leads'
      headers={LEAD_IMPORT_HEADERS}
      templatePath={IMPORT_TEMPLATE_PATHS.LEADS}
      batchSize={LEAD_IMPORT_BATCH_SIZE}
      importBatch={(rows) => importLeadsAction.executeAsync({ rows }).then((response) => response?.data?.data)}
      onClose={onClose}
      onImported={onImported}
    />
  )
}
