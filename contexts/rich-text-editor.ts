import { createContext } from 'react'

import type { FileAttachmentLimit } from '@/constants/file-attachment'
import type { RichTextFeatures, RichTextMode } from '@/constants/rich-text'

export type RichTextEditorContextValue = {
  mode: RichTextMode
  //* the file attachment module name, unset when uploads are off
  uploadKey?: string
  //* the record's id, or a draft id before it saves
  referenceId: string
  features: RichTextFeatures
  limits: FileAttachmentLimit[]
  isFullScreen: boolean
  toggleFullScreen: () => void
  isInfoOpen: boolean
  setIsInfoOpen: (isOpen: boolean) => void
  //* the media type whose url dialog is open
  mediaUrlType: string | null
  setMediaUrlType: (type: string | null) => void
  //* true while any upload runs, drives the bar under the toolbar
  isUploading: boolean
  //* counts running uploads, so the form can wait for them
  onUploadStart: () => void
  onUploadEnd: () => void
}

export const RichTextEditorContext = createContext<RichTextEditorContextValue | null>(null)
