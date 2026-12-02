'use server'

import z from 'zod'

import db from '@/lib/db'
import { logger } from '@/lib/logger'
import { getDisk } from '@/lib/storage'
import { getSetting, redactSettings, saveSetting } from '@/lib/setting'
import { action, authenticationMiddleware } from '@/lib/safe-action'
import { upsertSettingFormSchema } from '@/schema/setting'
import { SETTING_IMAGE_FIELDS, SETTING_KEYS, SettingKey } from '@/constants/setting'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { FILE_ATTACHMENT_IMAGE_TYPES, FILE_ATTACHMENT_MODULES } from '@/constants/file-attachment'

const settingKeySchema = z.enum(Object.values(SETTING_KEYS) as [SettingKey, ...SettingKey[]])

export const getSettingClient = action
  .use(authenticationMiddleware)
  .inputSchema(z.object({ key: settingKeySchema }))
  .action(async ({ ctx, parsedInput }) => {
    const { key } = parsedInput
    const value = await getSetting(key)
    const canEdit = !!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.EDIT, PERMISSIONS_CODES.SETTINGS)

    return redactSettings({ [key]: value }, canEdit)[key]
  })

export const upsertSetting = action
  .use(authenticationMiddleware)
  .inputSchema(upsertSettingFormSchema)
  .action(async ({ ctx, parsedInput }) => {
    const { key, value } = parsedInput
    const { userCode: currentUserCode } = ctx
    const actionTag = 'UPSERT_SETTING'

    if (!ctx.ability?.can(PERMISSIONS_ALLOWED_ACTIONS.EDIT, PERMISSIONS_CODES.SETTINGS)) {
      return { status: 403, error: true, message: 'Not allowed!', action: actionTag }
    }

    try {
      const imageFields: readonly string[] = SETTING_IMAGE_FIELDS[key as keyof typeof SETTING_IMAGE_FIELDS] ?? []
      const imageValues = value as Record<string, unknown>
      const keptIds = imageFields.map((field) => imageValues[field]).filter((id): id is string => typeof id === 'string')

      //* each image has to be an image uploaded to this section
      const attachments = keptIds.length > 0 ? await db.fileAttachment.findMany({ where: { id: { in: keptIds } } }) : []

      const paths = imageFields
        .filter((field) => {
          const id = imageValues[field]
          if (typeof id !== 'string') return false

          const attachment = attachments.find((a) => a.id === id)

          return (
            !attachment ||
            attachment.moduleName !== FILE_ATTACHMENT_MODULES.SETTINGS ||
            attachment.referenceId !== key ||
            !FILE_ATTACHMENT_IMAGE_TYPES.includes(attachment.mimeType)
          )
        })
        .map((field) => ({ field, message: 'Upload the image again' }))

      if (paths.length > 0) return { status: 400, error: true, message: 'Invalid image!', action: actionTag, paths }

      const setting = await db.$transaction(async (tx) => {
        const savedSetting = await saveSetting(tx, key, value, { updatedBy: currentUserCode })

        if (imageFields.length === 0) return savedSetting

        //* drop replaced images and uploads that were never saved
        const staleAttachments = await tx.fileAttachment.findMany({
          where: { moduleName: FILE_ATTACHMENT_MODULES.SETTINGS, referenceId: key, id: { notIn: keptIds } }
        })

        if (staleAttachments.length > 0) {
          await tx.fileAttachment.deleteMany({ where: { id: { in: staleAttachments.map((a) => a.id) } } })

          //! the object delete sits inside the transaction, a disk failure rolls the rows back
          for (const attachment of staleAttachments) {
            await getDisk(attachment.disk).delete(attachment.key)
          }
        }

        return savedSetting
      })

      return { status: 200, message: 'Settings saved successfully!', action: actionTag, data: { key, value: setting.value } }
    } catch (err: any) {
      logger.error(err, `[${actionTag}_ERROR]:`)

      return { error: true, status: 500, message: err instanceof Error ? err.message : 'Something went wrong!', action: actionTag }
    }
  })
