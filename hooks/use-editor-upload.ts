'use client'

import { useState } from 'react'
import { KEYS } from 'platejs'
import { toast } from 'sonner'

import { logger } from '@/lib/logger'
import { buildFileAttachmentUrl, uploadFileAttachment } from '@/lib/file-attachment'
import { useRichTextEditor } from '@/hooks/use-rich-text-editor'
import { findFileAttachmentLimit, type FileAttachmentLimitKind } from '@/constants/file-attachment'

//* plate media node type to its upload kind and feature
const MEDIA_KINDS: Record<string, FileAttachmentLimitKind> = {
  [KEYS.img]: 'image',
  [KEYS.video]: 'video',
  [KEYS.audio]: 'audio',
  [KEYS.file]: 'file'
}

export type EditorUploadedFile = { id: string; url: string; name: string }

//* what the file picker offers for a media type
export function useEditorUploadAccept(mediaType: string) {
  const { limits } = useRichTextEditor()
  const limit = limits.find((limit) => limit.kind === MEDIA_KINDS[mediaType])

  return limit ? [...Object.keys(limit.types), ...Object.values(limit.types).flat()] : []
}

type UseEditorUploadProps = {
  mediaType: string
  onError?: () => void
}

export function useEditorUpload({ mediaType, onError }: UseEditorUploadProps) {
  const { uploadKey, referenceId, features, limits, onUploadStart, onUploadEnd } = useRichTextEditor()

  const [uploadedFile, setUploadedFile] = useState<EditorUploadedFile>()
  const [uploadingFile, setUploadingFile] = useState<File>()
  const [progress, setProgress] = useState(0)
  const [isUploading, setIsUploading] = useState(false)

  const kind = MEDIA_KINDS[mediaType]
  const accept = useEditorUploadAccept(mediaType)

  async function uploadFile(file: File) {
    const limit = findFileAttachmentLimit(limits, file)

    if (!uploadKey) throw new Error('RichTextEditor needs an uploadKey to upload files.')

    if (!kind || !features[kind] || !limit || limit.kind !== kind) {
      toast.error(`${file.name}: type not allowed`)
      onError?.()
      return null
    }

    if (file.size > limit.maxSizeMb * 1024 * 1024) {
      toast.error(`${file.name}: ${limit.label} must be ${limit.maxSizeMb}MB or less`)
      onError?.()
      return null
    }

    setIsUploading(true)
    setUploadingFile(file)
    onUploadStart()

    try {
      const attachment = await uploadFileAttachment({ file, moduleName: uploadKey, referenceId, onProgress: setProgress })
      const uploaded = { id: attachment.id, url: buildFileAttachmentUrl(attachment.id), name: attachment.originalName }

      setUploadedFile(uploaded)

      return uploaded
    } catch (err: any) {
      logger.error(err, '[EDITOR_UPLOAD_ERROR]:')
      toast.error(`${file.name}: ${err?.message ?? 'Upload failed'}`)
      onError?.()

      return null
    } finally {
      setIsUploading(false)
      setProgress(0)
      onUploadEnd()
    }
  }

  return { accept, isUploading, progress, uploadedFile, uploadFile, uploadingFile }
}
