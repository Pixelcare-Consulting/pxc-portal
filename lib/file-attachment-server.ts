import 'server-only'

import db from '@/lib/db'
import { logger } from '@/lib/logger'
import { generateAttachmentKey, getDisk, removeEmptyFolders } from '@/lib/storage'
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
    await removeEmptyFolders(attachment.disk, [attachment.key])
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

type StoredObject = { disk: string; key: string }

//* draft files copied to the record's folder during a save
//! a disk copy can't roll back with the transaction, so the caller finishes or undoes it
export function createAttachmentMoves() {
  const sources: StoredObject[] = []
  const copies: StoredObject[] = []

  const deleteObjects = async (objects: StoredObject[], tag: string) => {
    for (const { disk, key } of objects) {
      try {
        await getDisk(disk).delete(key)
        await removeEmptyFolders(disk, [key])
      } catch (err: any) {
        logger.error(err, `[${tag}_ERROR]:`)
      }
    }
  }

  return {
    sources,
    copies,
    //* after the save commits, the draft copies go
    finish: () => deleteObjects(sources, 'FINISH_ATTACHMENT_MOVES'),
    //* after the save fails, the new copies go and the drafts stay
    undo: () => deleteObjects(copies, 'UNDO_ATTACHMENT_MOVES')
  }
}

export type AttachmentMoves = ReturnType<typeof createAttachmentMoves>

type SyncEditorAttachmentsInput = {
  uploadKey: string
  referenceId: string
  content: Value | null
  ability: AppAbility
  moves: AttachmentMoves
}

//* call inside the record's upsert transaction, once the record has its code
//* moves draft uploads onto the record, then drops files the content no longer uses
export async function syncEditorAttachments(
  tx: Prisma.TransactionClient,
  { uploadKey, referenceId, content, ability, moves }: SyncEditorAttachmentsInput
) {
  const ids = collectAttachmentIds(content)

  const drafts =
    ids.length > 0
      ? await tx.fileAttachment.findMany({
          where: { id: { in: ids }, moduleName: uploadKey, referenceId: { startsWith: RICH_TEXT_DRAFT_PREFIX } }
        })
      : []

  if (drafts.length > 0) {
    const permission = FILE_ATTACHMENT_MODULE_PERMISSIONS[uploadKey as FileAttachmentModule]
    const uploadActions = FILE_ATTACHMENT_MODULE_UPLOAD_ACTIONS[uploadKey] ?? [PERMISSIONS_ALLOWED_ACTIONS.CREATE]

    if (!permission || !uploadActions.some((uploadAction) => ability?.can(uploadAction, permission))) {
      throw new Error('Not allowed to attach these files')
    }

    //* each draft file moves into the record's folder
    for (const draft of drafts) {
      const key = generateAttachmentKey({ moduleName: uploadKey, segments: [referenceId], id: draft.id, originalName: draft.originalName })

      await getDisk(draft.disk).copy(draft.key, key)
      moves.copies.push({ disk: draft.disk, key })
      moves.sources.push({ disk: draft.disk, key: draft.key })

      await tx.fileAttachment.update({ where: { id: draft.id }, data: { referenceId, key } })
    }
  }

  const unused = await tx.fileAttachment.findMany({ where: { moduleName: uploadKey, referenceId, id: { notIn: ids } } })

  await deleteFileAttachmentRows(tx, unused)
}
