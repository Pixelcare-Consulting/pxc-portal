'use client'

import { useEffect, useState } from 'react'

import { useRichTextEditor } from '@/hooks/use-rich-text-editor'
import { cn } from '@/lib/utils'

const START_PROGRESS = 8
const MAX_CRAWL_PROGRESS = 95

//* a top loader style line under the toolbar while files upload
export function RichTextUploadBar() {
  const { isUploading } = useRichTextEditor()
  const [progress, setProgress] = useState<number | null>(null)

  useEffect(() => {
    if (isUploading) {
      setProgress(START_PROGRESS)

      //* crawl toward the end, slower the closer it gets
      const timer = setInterval(() => {
        setProgress((current) => (current ?? START_PROGRESS) + (MAX_CRAWL_PROGRESS - (current ?? START_PROGRESS)) * 0.08)
      }, 200)

      return () => clearInterval(timer)
    }

    //* finish the line, then hide it
    setProgress((current) => (current === null ? null : 100))

    const timer = setTimeout(() => setProgress(null), 500)

    return () => clearTimeout(timer)
  }, [isUploading])

  if (progress === null) return null

  return (
    <div className='pointer-events-none absolute inset-x-0 -bottom-px h-1 overflow-hidden' role='progressbar' aria-label='Uploading'>
      <div
        className={cn('bg-loading-bar h-full transition-[width,opacity] duration-200 ease-out', progress === 100 && 'opacity-0 delay-200')}
        style={{ width: `${progress}%` }}
      />
    </div>
  )
}
