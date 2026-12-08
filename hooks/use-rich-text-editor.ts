'use client'

import { useContext } from 'react'

import { RichTextEditorContext } from '@/contexts/rich-text-editor'

export function useRichTextEditor() {
  const context = useContext(RichTextEditorContext)

  if (!context) throw new Error('useRichTextEditor must be used within a RichTextEditor.')

  return context
}

export function useRichTextFeatures() {
  return useRichTextEditor().features
}
