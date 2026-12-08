'use client'

import { CaptionPlugin } from '@platejs/caption/react'
import { AudioPlugin, FilePlugin, ImagePlugin, MediaEmbedPlugin, PlaceholderPlugin, VideoPlugin } from '@platejs/media/react'
import { KEYS, PathApi } from 'platejs'

import { AudioElement } from '@/components/ui/media-audio-node'
import { MediaEmbedElement } from '@/components/ui/media-embed-node'
import { FileElement } from '@/components/ui/media-file-node'
import { ImageElement } from '@/components/ui/media-image-node'
import { PlaceholderElement } from '@/components/ui/media-placeholder-node'
import { MediaPreviewDialog } from '@/components/ui/media-preview-dialog'
import { MediaUploadToast } from '@/components/ui/media-upload-toast'
import { VideoElement } from '@/components/ui/media-video-node'

export const MediaKit = [
  ImagePlugin.configure({
    options: { disableUploadInsert: true },
    render: { afterEditable: MediaPreviewDialog, node: ImageElement }
  }),
  MediaEmbedPlugin.withComponent(MediaEmbedElement),
  VideoPlugin.withComponent(VideoElement),
  AudioPlugin.withComponent(AudioElement),
  FilePlugin.withComponent(FileElement),
  PlaceholderPlugin.configure({
    options: { disableEmptyPlaceholder: true },
    handlers: {
      //! plate's paste replaces any block with no text, which deletes a selected image, file or code block
      onPaste: ({ editor, event }) => {
        const { files, types } = event.clipboardData

        if (files.length === 0 || types.includes('text/html')) return false

        event.preventDefault()
        event.stopPropagation()

        const { insert } = editor.getTransforms(PlaceholderPlugin)
        const block = editor.api.block({ highest: true })

        //* only an empty paragraph gives its spot to the file
        if (block && editor.api.isEmpty(block[0])) {
          const count = editor.children.length

          insert.media(files, { at: block[1], nextBlock: false })

          //* drop the empty line only once the file went in, a refused file keeps it
          if (editor.children.length > count) editor.tf.removeNodes({ at: PathApi.next(block[1]) })

          return true
        }

        insert.media(files, { nextBlock: false })

        return true
      }
    },
    render: { afterEditable: MediaUploadToast, node: PlaceholderElement }
  }),
  CaptionPlugin.configure({
    options: {
      query: {
        allow: [KEYS.img, KEYS.video, KEYS.audio, KEYS.file, KEYS.mediaEmbed]
      }
    }
  })
]
