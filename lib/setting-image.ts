import { NextResponse } from 'next/server'
import { Readable } from 'node:stream'

import db from '@/lib/db'
import { logger } from '@/lib/logger'
import { getDisk } from '@/lib/storage'
import { getSetting } from '@/lib/setting'
import { SETTING_KEYS } from '@/constants/setting'
import { FILE_ATTACHMENT_MODULES } from '@/constants/file-attachment'

type AppImageField = 'logoId' | 'markId'

//! public, no session check, so it only ever serves a saved app image
export async function serveSettingImage(field: AppImageField) {
  try {
    const appSettings = await getSetting(SETTING_KEYS.APP)
    const id = appSettings[field]

    if (!id) return NextResponse.json({ message: 'Image not found' }, { status: 404 })

    const fileAttachment = await db.fileAttachment.findUnique({ where: { id } })

    //! the id must still point at a settings image for this section
    if (
      !fileAttachment ||
      fileAttachment.moduleName !== FILE_ATTACHMENT_MODULES.SETTINGS ||
      fileAttachment.referenceId !== SETTING_KEYS.APP
    ) {
      return NextResponse.json({ message: 'Image not found' }, { status: 404 })
    }

    const disk = getDisk(fileAttachment.disk)

    if (!(await disk.exists(fileAttachment.key))) return NextResponse.json({ message: 'Image not found' }, { status: 404 })

    const stream = Readable.toWeb(await disk.getStream(fileAttachment.key)) as ReadableStream

    return new NextResponse(stream, {
      headers: {
        'Content-Type': fileAttachment.mimeType,
        'Content-Length': String(fileAttachment.size),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      }
    })
  } catch (err: any) {
    logger.error(err, '[SERVE_SETTING_IMAGE_ERROR]:')
    return NextResponse.json({ message: 'Something went wrong! Please try again later.' }, { status: 500 })
  }
}
