'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useAction } from 'next-safe-action/hooks'
import { toast } from 'sonner'

import Modal from '@/components/modal'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import LoadingButton from '@/components/forms/button-field'
import { Icons } from '@/components/icons'
import { logger } from '@/lib/logger'
import { cn } from '@/lib/utils'
import { getRefOrderEntriesClient, reorderReferences } from '@/actions/references'
import { RefKey, RefOrderEntry } from '@/types/references'
import RefReorderList from './ref-reorder-list'

const compareNames = (a: RefOrderEntry, b: RefOrderEntry) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true })

type RefReorderModalProps = {
  isOpen: boolean
  refKey: RefKey
  title: string
  onClose: () => void
  onSuccess: () => void
}

//* drag the entries into place, then save the whole order at once
export default function RefReorderModal({ isOpen, refKey, title, onClose, onSuccess }: RefReorderModalProps) {
  const [entries, setEntries] = useState<RefOrderEntry[]>([])
  const [loadedCodes, setLoadedCodes] = useState<string[]>([])
  const [isMoving, setIsMoving] = useState(false)
  const [isLoadFailed, setIsLoadFailed] = useState(false)
  const [isLoaded, setIsLoaded] = useState(false)

  //* the order before A-Z, put back when A-Z is clicked again
  const beforeSortRef = useRef<RefOrderEntry[] | null>(null)

  const loadAction = useAction(getRefOrderEntriesClient)
  const reorderAction = useAction(reorderReferences)

  const isSaving = reorderAction.isExecuting

  const isChanged = useMemo(() => entries.some((entry, index) => entry.code !== loadedCodes[index]), [entries, loadedCodes])

  const isSortedByName = useMemo(
    () => entries.length > 1 && entries.every((entry, index) => index === 0 || compareNames(entries[index - 1], entry) <= 0),
    [entries]
  )

  const loadEntries = async () => {
    setIsLoadFailed(false)

    try {
      const response = await loadAction.executeAsync({ key: refKey })
      const data = response?.data

      if (!data) {
        setIsLoadFailed(true)
        return
      }

      setEntries(data)
      setLoadedCodes(data.map(({ code }) => code))
      setIsLoaded(true)
    } catch (err: any) {
      logger.error(err, '[REF_REORDER_LOAD_ERROR]:')
      setIsLoadFailed(true)
    }
  }

  const handleSortByName = () => {
    if (isSortedByName) {
      if (beforeSortRef.current) setEntries(beforeSortRef.current)
      beforeSortRef.current = null
      return
    }

    beforeSortRef.current = entries
    setEntries([...entries].sort(compareNames))
  }

  const handleSave = async () => {
    try {
      const response = await reorderAction.executeAsync({ key: refKey, codes: entries.map(({ code }) => code) })
      const result = response?.data

      if (!result) {
        toast.error('Something went wrong! Please try again later.')
        return
      }

      //* the dialog stays open, so the user keeps the order they made
      if (result.error) {
        toast.error(result.message)
        return
      }

      toast.success(result.message)
      onSuccess()
      onClose()
    } catch (err: any) {
      logger.error(err, '[REF_REORDER_ERROR]:')
      toast.error('Something went wrong! Please try again later.')
    }
  }

  //* each open reads the latest order
  useEffect(() => {
    if (!isOpen) return

    setEntries([])
    setLoadedCodes([])
    setIsLoaded(false)
    setIsMoving(false)
    beforeSortRef.current = null
    loadEntries()
  }, [isOpen])

  const renderBody = () => {
    if (isLoadFailed) {
      return (
        <div className='flex flex-col items-center gap-3 py-8 text-sm'>
          <p className='text-muted-foreground'>Could not load the entries.</p>
          <Button type='button' variant='outline' onClick={loadEntries}>
            <Icons.refresh /> Retry
          </Button>
        </div>
      )
    }

    if (loadAction.isExecuting || !isLoaded) {
      return (
        <div className='flex flex-col gap-2'>
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className='h-9 w-full' />
          ))}
        </div>
      )
    }

    if (entries.length === 0) return <p className='text-muted-foreground py-8 text-center text-sm'>No entries to reorder.</p>

    return <RefReorderList entries={entries} isDisabled={isSaving} onChange={setEntries} onMovingChange={setIsMoving} />
  }

  return (
    <Modal
      isOpen={isOpen}
      size='md'
      title={`Reorder ${title}`}
      description='Drag the entries, or use Space and the arrow keys on a grip.'
      isCloseOnOutsideClick={false}
      isCloseOnEscape={!isMoving && !isSaving}
      //* the X has no disabled state, so a close during a save is ignored
      onClose={() => !isSaving && onClose()}
      footer={
        <>
          <Button type='button' variant='outline' onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>

          <LoadingButton type='button' isLoading={isSaving} disabled={!isChanged || isMoving || isSaving} onClick={handleSave}>
            <Icons.save /> Save
          </LoadingButton>
        </>
      }
    >
      <div className='flex flex-col gap-3'>
        <div className='flex justify-end'>
          <Button
            type='button'
            variant={isSortedByName ? 'default' : 'outline'}
            size='sm'
            aria-pressed={isSortedByName}
            className={cn(isSortedByName && 'shadow-sm')}
            onClick={handleSortByName}
            disabled={isSaving || isMoving || entries.length < 2}
          >
            <Icons.arrowDownAZ /> A-Z
          </Button>
        </div>

        {renderBody()}
      </div>
    </Modal>
  )
}
