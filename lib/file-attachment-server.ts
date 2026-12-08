import 'server-only'

import db from '@/lib/db'
import { logger } from '@/lib/logger'
import { getDisk } from '@/lib/storage'
import { collectAttachmentIds } from '@/lib/rich-text'
import { RICH_TEXT_DRAFT_MAX_AGE_MS, RICH_TEXT_DRAFT_PREFIX } from '@/constants/rich-text'
import { PERMISSIONS_ALLOWED_ACTIONS } from '@/constants/permission'
import {
  FILE_ATTACHMENT_MODULE_PERMISSIONS,
  FILE_ATTACHMENT_MODULE_UPLOAD_ACTIONS,
  type FileAttachmentModule
} from '@/constants/file-attachment'
import type { Value } from 'platejs'
import type { AppAbility } from '@/lib/rbac'
import type { FileAttachment, Prisma } from '@/prisma/generated/client'

//! the object delete sits inside the transaction, a disk failure rolls the rows back
export async function deleteFileAttachmentRows(tx: Prisma.TransactionClient, attachments: FileAttachment[]) {
  if (attachments.length === 0) return

  await tx.fileAttachment.deleteMany({ where: { id: { in: attachments.map((a) => a.id) } } })

  for (const attachment of attachments) {
    await getDisk(attachment.disk).delete(attachment.key)
  }
}

//* editor uploads never saved, cleared on the next upload so no cron is needed
export async function sweepStaleDrafts() {
  try {
    const cutoff = new Date(Date.now() - RICH_TEXT_DRAFT_MAX_AGE_MS)

    const staleDrafts = await db.fileAttachment.findMany({
      where: { referenceId: { startsWith: RICH_TEXT_DRAFT_PREFIX }, uploadedAt: { lt: cutoff } }
    })

    if (staleDrafts.length === 0) return

    await db.$transaction(async (tx) => deleteFileAttachmentRows(tx, staleDrafts))
  } catch (err: any) {
    logger.error(err, '[SWEEP_STALE_DRAFTS_ERROR]:')
  }
}

type SyncEditorAttachmentsInput = {
  uploadKey: string
  referenceId: string
  content: Value | null
  ability: AppAbility
}

//* call inside the record's upsert transaction, once the record has its code
//* moves draft uploads onto the record, then drops files the content no longer uses
export async function syncEditorAttachments(
  tx: Prisma.TransactionClient,
  { uploadKey, referenceId, content, ability }: SyncEditorAttachmentsInput
) {
  const ids = collectAttachmentIds(content)

  const drafts =
    ids.length > 0
      ? await tx.fileAttachment.findMany({
          where: { id: { in: ids }, moduleName: uploadKey, referenceId: { startsWith: RICH_TEXT_DRAFT_PREFIX } },
          select: { id: true }
        })
      : []

  if (drafts.length > 0) {
    const permission = FILE_ATTACHMENT_MODULE_PERMISSIONS[uploadKey as FileAttachmentModule]
    const uploadAction = FILE_ATTACHMENT_MODULE_UPLOAD_ACTIONS[uploadKey] ?? PERMISSIONS_ALLOWED_ACTIONS.CREATE

    if (!permission || !ability?.can(uploadAction, permission)) throw new Error('Not allowed to attach these files')

    //! the stored key keeps its draft path, the row's disk and key still find it
    await tx.fileAttachment.updateMany({ where: { id: { in: drafts.map((d) => d.id) } }, data: { referenceId } })
  }

  const unused = await tx.fileAttachment.findMany({ where: { moduleName: uploadKey, referenceId, id: { notIn: ids } } })

  await deleteFileAttachmentRows(tx, unused)
}
