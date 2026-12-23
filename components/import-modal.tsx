'use client'

import { useState } from 'react'

import Alert from '@/components/alert'
import Modal from '@/components/modal'
import LoadingButton from '@/components/forms/button-field'
import ImportErrorTable from '@/components/import-error-table'
import { Icons } from '@/components/icons'
import { Button, buttonVariants } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import {
  FileUpload,
  FileUploadDropzone,
  FileUploadItem,
  FileUploadItemDelete,
  FileUploadItemMetadata,
  FileUploadItemPreview,
  FileUploadList,
  FileUploadTrigger
} from '@/components/ui/file-upload'
import { useImport } from '@/hooks/use-import'
import { useLastImport } from '@/hooks/use-last-import'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { formatDate } from '@/lib/utils'
import { ImportBatchResult, ImportRow } from '@/types/import'

type ImportModalProps = {
  isOpen: boolean
  userCode: number | null
  title: string
  description: string
  warning?: string
  moduleName: string
  entityName: string
  headers: readonly string[]
  templatePath: string
  batchSize?: number
  importBatch: (rows: ImportRow[]) => Promise<ImportBatchResult | undefined>
  onClose: () => void
  onImported: () => void
}

export default function ImportModal({
  isOpen,
  userCode,
  title,
  description,
  warning,
  moduleName,
  entityName,
  headers,
  templatePath,
  batchSize,
  importBatch,
  onClose,
  onImported
}: ImportModalProps) {
  const [file, setFile] = useState<File | null>(null)
  const [isHideLastImport, setIsHideLastImport] = useState(false)

  const { lastImport, save: saveLastImport, clear: clearLastImport } = useLastImport(moduleName, userCode)

  const { stats, status, start, reset } = useImport({
    headers,
    entityName,
    batchSize,
    importBatch,
    onFinish: (result, fileName) => {
      //* keep only a result with errors
      if (result.errors.length > 0) saveLastImport({ fileName, finishedAt: new Date().toISOString(), stats: result })
      else clearLastImport()

      if (result.imported > 0) onImported()
    }
  })

  const isProcessing = status === 'processing'

  //* the saved result shows when idle, until the user picks import another
  const savedImport = isHideLastImport ? null : lastImport
  const result = status === 'idle' ? savedImport?.stats : stats
  const isShowResult = status === 'completed' || (status === 'idle' && !!savedImport)

  const handleClose = () => {
    if (isProcessing) return

    setFile(null)
    setIsHideLastImport(false)
    reset()
    onClose()
  }

  const guardSubmit = useSubmitGuard()

  const handleImport = guardSubmit(async () => {
    if (!file) return
    await start(file)
    setFile(null)
  })

  const handleClear = () => {
    clearLastImport()
    reset()
  }

  //* the saved result stays in storage, only the view moves on
  const handleImportAnother = () => {
    setIsHideLastImport(true)
    reset()
  }

  return (
    <Modal
      isOpen={isOpen}
      title={title}
      description={description}
      size='xl'
      isHideCloseButton={isProcessing}
      isCloseOnOutsideClick={!isProcessing}
      isCloseOnEscape={!isProcessing}
      onClose={handleClose}
    >
      <div className='flex min-w-0 flex-col gap-4'>
        {status === 'idle' && !savedImport && (
          <>
            <Alert variant='warning' message={warning} />

            <div className='flex flex-wrap items-center justify-between gap-2'>
              <div className='text-muted-foreground text-sm'>
                Columns, in order: <span className='text-foreground font-medium'>{headers.join(', ')}</span>
              </div>

              {/* //* skip the top loader, a download never navigates */}
              <a
                href={templatePath}
                download
                onClick={(e) => e.stopPropagation()}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <Icons.download /> Download template
              </a>
            </div>

            {/* //* one file at a time, a new pick replaces the current one */}
            <FileUpload
              className='w-full'
              value={file ? [file] : []}
              onValueChange={(next) => setFile(next.at(-1) ?? null)}
              accept='.xlsx'
              multiple={false}
            >
              <FileUploadDropzone>
                <div className='flex flex-col items-center gap-1 text-center'>
                  <div className='flex items-center justify-center rounded-full border p-2.5'>
                    <Icons.upload className='text-muted-foreground size-6' />
                  </div>
                  <p className='text-sm font-medium'>Drag & drop the .xlsx file here</p>
                  <p className='text-muted-foreground text-xs'>Or click to browse, one file only</p>
                </div>
                <FileUploadTrigger asChild>
                  <Button variant='outline' size='sm' className='mt-2 w-fit'>
                    Browse files
                  </Button>
                </FileUploadTrigger>
              </FileUploadDropzone>

              {file && (
                <FileUploadList>
                  <FileUploadItem value={file}>
                    <FileUploadItemPreview />
                    <FileUploadItemMetadata />
                    <FileUploadItemDelete asChild>
                      <Button variant='ghost' size='icon' className='size-7'>
                        <Icons.x />
                      </Button>
                    </FileUploadItemDelete>
                  </FileUploadItem>
                </FileUploadList>
              )}
            </FileUpload>

            <div className='flex justify-end'>
              <LoadingButton type='button' onClick={handleImport} disabled={!file}>
                <Icons.upload /> Import
              </LoadingButton>
            </div>
          </>
        )}

        {isProcessing && (
          <div className='flex flex-col gap-2'>
            <div className='flex items-center justify-between text-sm'>
              {/* //* total stays 0 while the file is still being read */}
              <span>{stats.total === 0 ? 'Reading file…' : `Processing ${stats.processed} of ${stats.total}`}</span>
              <span className='font-medium'>{stats.progress}%</span>
            </div>

            {/* //* no fill animation, the bar matches the percentage right away */}
            <Progress value={stats.progress} className='[&_[data-slot=progress-indicator]]:transition-none' />

            <div className='text-muted-foreground flex gap-4 text-xs'>
              <span>Imported: {stats.imported}</span>
              <span>Errors: {stats.errors.length}</span>
            </div>
          </div>
        )}

        {isShowResult && result && (
          <>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <div className='flex flex-col gap-0.5'>
                <p className='text-sm font-medium'>
                  {result.imported} of {result.total} {entityName} imported, {result.errors.length}{' '}
                  {result.errors.length === 1 ? 'row' : 'rows'} with errors
                </p>

                {status === 'idle' && savedImport && (
                  <p className='text-muted-foreground text-xs'>
                    Last import: {savedImport.fileName}, {formatDate(new Date(savedImport.finishedAt), 'MMM dd, yyyy hh:mm a')}
                  </p>
                )}
              </div>

              <div className='flex gap-2'>
                {lastImport && (
                  <Button type='button' variant='outline' size='sm' onClick={handleClear}>
                    <Icons.trash /> Clear
                  </Button>
                )}

                <Button type='button' size='sm' onClick={handleImportAnother}>
                  <Icons.upload /> Import another
                </Button>
              </div>
            </div>

            {result.errors.length > 0 && <ImportErrorTable errors={result.errors} />}
          </>
        )}
      </div>
    </Modal>
  )
}
