'use client'

import { DragEvent, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { FieldPath, FieldValues, useController, useFormContext } from 'react-hook-form'
import { formatBytes } from 'bytes-formatter'
import { toast } from 'sonner'

import { Field, FieldDescription, FieldError, FieldLabel } from '../ui/field'
import { Button } from '../ui/button'
import { Icons } from '../icons'
import { TooltipWrapper } from '../tooltip-wrapper'
import { buildFileAttachmentUrl } from '@/lib/file-attachment'
import { cn } from '@/lib/utils'
import { SettingImagesContext } from '@/contexts/setting-images'
import { useFileAttachmentById } from '@/hooks/safe-actions/file-attachment'
import { FILE_ATTACHMENT_IMAGE_TYPES, FILE_ATTACHMENT_MAX_SIZE_MB } from '@/constants/file-attachment'

type SettingImageFieldProps<T extends FieldValues> = {
  name: FieldPath<T>
  label: string
  description?: string
  isDisabled?: boolean
  //* shown in a tooltip on an info icon beside the label, e.g. the recommended size
  hint?: string
  //* defaults to every image type uploads allow
  acceptedTypes?: string[]
  acceptedLabel?: string
  className?: string
}

const MAX_SIZE_BYTES = FILE_ATTACHMENT_MAX_SIZE_MB * 1024 * 1024

//* 'image/jpeg' reads as JPEG
const toTypeLabel = (types: string[]) => types.map((type) => type.split('/')[1].toUpperCase()).join(', ')

//* slim dropzone that turns into a file row, a picked file waits for the form's save to upload
export default function SettingImageField<T extends FieldValues>({
  name,
  label,
  description,
  isDisabled,
  hint,
  acceptedTypes = FILE_ATTACHMENT_IMAGE_TYPES,
  acceptedLabel = 'a PNG, JPEG, or WebP image',
  className
}: SettingImageFieldProps<T>) {
  const { control } = useFormContext<T>()
  const { field, fieldState } = useController({ name, control })
  const settingImages = useContext(SettingImagesContext)

  const inputRef = useRef<HTMLInputElement>(null)
  const [isDragOver, setIsDragOver] = useState(false)
  const [brokenId, setBrokenId] = useState<string | null>(null)

  const id: string | null = field.value ?? null
  const stagedFile = settingImages?.files[name] ?? null
  const progress = settingImages?.progress[name]

  //* the row shows the saved file's name and size
  const fileAttachment = useFileAttachmentById(stagedFile ? null : id)
  const fileMeta = fileAttachment.data?.id === id ? fileAttachment.data : null
  const isMissing = brokenId === id || (!fileAttachment.isLoading && fileAttachment.data === null && !!id)

  const stagedUrl = useMemo(() => (stagedFile ? URL.createObjectURL(stagedFile) : null), [stagedFile])

  useEffect(() => {
    return () => {
      if (stagedUrl) URL.revokeObjectURL(stagedUrl)
    }
  }, [stagedUrl])

  const handleFile = (file?: File) => {
    if (!file || isDisabled || progress !== undefined) return

    //* checked again on the server, this only saves a wasted upload
    if (!acceptedTypes.includes(file.type)) return toast.error(`Choose ${acceptedLabel}`)
    if (file.size > MAX_SIZE_BYTES) return toast.error(`Image must be ${FILE_ATTACHMENT_MAX_SIZE_MB}MB or less`)

    settingImages?.onStage(name, file)
  }

  const handleRemove = () => {
    settingImages?.onStage(name, null)
    field.onChange(null)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragOver(false)
    handleFile(event.dataTransfer.files?.[0])
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (!isDisabled) setIsDragOver(true)
  }

  const renderThumb = (src: string | null) => (
    <div className='bg-muted/50 flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md border'>
      {src ? (
        <img src={src} alt={label} className='size-9 object-contain' onError={() => id && setBrokenId(id)} />
      ) : (
        <Icons.image className='text-muted-foreground size-5' />
      )}
    </div>
  )

  const renderActions = () =>
    !isDisabled && (
      <div className='flex shrink-0 items-center gap-1'>
        <TooltipWrapper label='Replace'>
          <Button type='button' variant='outline' size='icon' disabled={progress !== undefined} onClick={() => inputRef.current?.click()}>
            <Icons.upload />
          </Button>
        </TooltipWrapper>

        <TooltipWrapper label='Remove'>
          <Button
            type='button'
            variant='outline'
            size='icon'
            className='text-destructive'
            disabled={progress !== undefined}
            onClick={handleRemove}
          >
            <Icons.trash />
          </Button>
        </TooltipWrapper>
      </div>
    )

  return (
    <Field data-disabled={isDisabled} data-invalid={fieldState.invalid} className={className}>
      <div className='flex items-center gap-1.5'>
        <FieldLabel isDisabled={isDisabled}>{label}</FieldLabel>

        {hint && (
          <TooltipWrapper label={hint} delayDuration={100} className='max-w-xs'>
            <button
              type='button'
              aria-label={`About the ${label.toLowerCase()} image`}
              className='text-muted-foreground hover:text-foreground'
            >
              <Icons.info className='size-3.5' />
            </button>
          </TooltipWrapper>
        )}
      </div>

      <input
        ref={inputRef}
        type='file'
        accept={acceptedTypes.join(',')}
        className='hidden'
        onChange={(event) => {
          handleFile(event.target.files?.[0])
          event.target.value = ''
        }}
      />

      {stagedFile ? (
        <div className='flex items-center gap-3 rounded-lg border p-2'>
          {renderThumb(stagedUrl)}

          <div className='flex min-w-0 flex-1 flex-col gap-1'>
            <span className='truncate text-sm font-medium'>{stagedFile.name}</span>

            {/* //* progress shows only while the save uploads it */}
            {progress !== undefined ? (
              <>
                <div className='bg-muted h-1 overflow-hidden rounded-full'>
                  <div className='bg-primary h-full transition-[width]' style={{ width: `${progress}%` }} />
                </div>
                <span className='text-muted-foreground text-xs'>
                  {progress}% of {formatBytes(stagedFile.size)}
                </span>
              </>
            ) : (
              <span className='text-muted-foreground text-xs'>
                {formatBytes(stagedFile.size)} · {toTypeLabel([stagedFile.type])}
              </span>
            )}
          </div>

          {renderActions()}
        </div>
      ) : id ? (
        <div className='flex items-center gap-3 rounded-lg border p-2'>
          {renderThumb(isMissing ? null : buildFileAttachmentUrl(id))}

          <div className='flex min-w-0 flex-1 flex-col'>
            {/* //* a missing file keeps the row so it can still be replaced or removed */}
            <span className='truncate text-sm font-medium'>{isMissing ? 'Image not found' : (fileMeta?.originalName ?? 'Loading...')}</span>
            {fileMeta && (
              <span className='text-muted-foreground text-xs'>
                {formatBytes(fileMeta.size)} · {toTypeLabel([fileMeta.mimeType])}
              </span>
            )}
          </div>

          {renderActions()}
        </div>
      ) : (
        <div
          role='button'
          tabIndex={isDisabled ? -1 : 0}
          aria-disabled={isDisabled}
          onClick={() => !isDisabled && inputRef.current?.click()}
          onKeyDown={(event) => {
            if (!isDisabled && (event.key === 'Enter' || event.key === ' ')) {
              event.preventDefault()
              inputRef.current?.click()
            }
          }}
          onDragOver={handleDragOver}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={cn(
            'bg-muted/30 flex items-center gap-3 rounded-lg border border-dashed p-2 transition-colors',
            isDisabled ? 'cursor-not-allowed opacity-60' : 'hover:bg-muted/60 cursor-pointer',
            isDragOver && 'border-primary bg-primary/5'
          )}
        >
          <div className='bg-background flex size-11 shrink-0 items-center justify-center rounded-md border'>
            <Icons.upload className='text-muted-foreground size-5' />
          </div>

          <div className='flex min-w-0 flex-col'>
            <span className='text-sm font-medium'>
              {isDisabled ? (
                'No image'
              ) : (
                <>
                  Drop an image or <span className='text-primary underline underline-offset-2'>browse</span>
                </>
              )}
            </span>
            <span className='text-muted-foreground text-xs'>
              {toTypeLabel(acceptedTypes)}, up to {FILE_ATTACHMENT_MAX_SIZE_MB}MB
            </span>
          </div>
        </div>
      )}

      {description && <FieldDescription>{description}</FieldDescription>}
      {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
    </Field>
  )
}
