import { useState } from 'react'
import { toast } from 'sonner'

import { parseExcelFile } from '@/lib/xlsx'
import { logger } from '@/lib/logger'
import { IMPORT_BATCH_SIZE, IMPORT_GENERIC_ERROR_ENTRY, INITIAL_IMPORT_STATS } from '@/constants/import'
import { ImportBatchResult, ImportRow, ImportStats, ImportStatus } from '@/types/import'

type UseImportOptions = {
  headers: readonly string[]
  entityName: string
  batchSize?: number
  importBatch: (rows: ImportRow[]) => Promise<ImportBatchResult | undefined>
  onFinish?: (stats: ImportStats, fileName: string) => void
}

export function useImport({ headers, entityName, batchSize = IMPORT_BATCH_SIZE, importBatch, onFinish }: UseImportOptions) {
  const [stats, setStats] = useState<ImportStats>(INITIAL_IMPORT_STATS)
  const [status, setStatus] = useState<ImportStatus>('idle')

  const reset = () => {
    setStats(INITIAL_IMPORT_STATS)
    setStatus('idle')
  }

  const start = async (file: File) => {
    setStatus('processing')
    setStats(INITIAL_IMPORT_STATS)

    try {
      //* parse excel file
      const parsedData = await parseExcelFile({ file, header: [...headers], isRaw: false })

      //* blank rows are already skipped, __rowNum__ is the row's 0-based sheet position
      const toImportRows: ImportRow[] = parsedData.map((data) => ({
        rowNumber: data.__rowNum__ + 1,
        values: Object.fromEntries(headers.map((header) => [header, String(data?.[header] ?? '').trim()]))
      }))

      if (toImportRows.length === 0) {
        toast.error('The file has no rows to import')
        setStatus('idle')
        return
      }

      let current: ImportStats = { ...INITIAL_IMPORT_STATS, total: toImportRows.length }
      setStats(current)

      //* trigger write by batch
      for (let i = 0; i < toImportRows.length; i += batchSize) {
        const batch = toImportRows.slice(i, i + batchSize)
        let result: ImportBatchResult | undefined

        try {
          result = await importBatch(batch)
        } catch (err: any) {
          logger.error(err, '[IMPORT_ERROR]:')
        }

        //* no response means the whole batch failed
        const batchResult = result ?? {
          imported: 0,
          errors: batch.map((row) => ({ rowNumber: row.rowNumber, row: row.values, entries: [IMPORT_GENERIC_ERROR_ENTRY] }))
        }

        const processed = current.processed + batch.length

        current = {
          ...current,
          processed,
          imported: current.imported + batchResult.imported,
          progress: Math.round((processed / current.total) * 100),
          errors: [...current.errors, ...[...batchResult.errors].sort((a, b) => a.rowNumber - b.rowNumber)]
        }

        setStats(current)
      }

      setStatus('completed')
      onFinish?.(current, file.name)

      const message = `${current.imported} of ${current.total} ${entityName} imported`

      if (current.errors.length > 0) toast.warning(message)
      else toast.success(message)
    } catch (err: any) {
      logger.error(err, '[IMPORT_ERROR]:')
      toast.error(err?.message || 'Failed to import file')
      setStatus('idle')
    }
  }

  return { stats, status, start, reset }
}
