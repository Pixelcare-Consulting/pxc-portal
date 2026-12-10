'use client'

import { createPlatePlugin } from 'platejs/react'

import { RichTextUploadBar } from '@/components/editor/rich-text-upload-bar'
import { FixedToolbar } from '@/components/ui/fixed-toolbar'
import { FixedToolbarButtons } from '@/components/ui/fixed-toolbar-buttons'

export const FixedToolbarKit = [
  createPlatePlugin({
    key: 'fixed-toolbar',
    render: {
      beforeEditable: () => (
        //* wrap groups onto new lines instead of scrolling
        <FixedToolbar className='border-b-input flex-wrap overflow-x-visible'>
          <FixedToolbarButtons />
          <RichTextUploadBar />
        </FixedToolbar>
      )
    }
  })
]
