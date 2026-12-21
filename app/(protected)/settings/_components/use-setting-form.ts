'use client'

import { useCallback, useMemo, useState } from 'react'
import { useRouter } from 'nextjs-toploader/app'
import { useAction } from 'next-safe-action/hooks'
import { FieldValues, Path, PathValue, UseFormReturn } from 'react-hook-form'
import { toast } from 'sonner'

import { upsertSetting } from '@/actions/setting'
import { uploadFileAttachment } from '@/lib/file-attachment'
import { logger } from '@/lib/logger'
import { SettingImages } from '@/contexts/setting-images'
import { SettingKey } from '@/constants/setting'
import { FILE_ATTACHMENT_MODULES } from '@/constants/file-attachment'
import { UpsertSettingForm } from '@/schema/setting'

//* one save flow for every section form, staged images upload first, then the section saves
export function useSettingForm<T extends FieldValues>(key: SettingKey, form: UseFormReturn<T>) {
  const router = useRouter()
  const upsertSettingAction = useAction(upsertSetting)

  const [files, setFiles] = useState<Record<string, File>>({})
  const [progress, setProgress] = useState<Record<string, number>>({})
  const [isUploading, setIsUploading] = useState(false)

  const handleStage = useCallback((name: string, file: File | null) => {
    setFiles((prev) => {
      const next = { ...prev }

      if (file) next[name] = file
      else delete next[name]

      return next
    })
  }, [])

  const settingImages = useMemo<SettingImages>(() => ({ files, progress, onStage: handleStage }), [files, progress, handleStage])

  //* uploads each staged image, returns its new id per field or null when one fails
  const uploadStagedImages = async () => {
    const ids: Record<string, string> = {}

    for (const [name, file] of Object.entries(files)) {
      try {
        setProgress((prev) => ({ ...prev, [name]: 0 }))

        const uploaded = await uploadFileAttachment({
          file,
          moduleName: FILE_ATTACHMENT_MODULES.SETTINGS,
          referenceId: key,
          onProgress: (percent) => setProgress((prev) => ({ ...prev, [name]: percent }))
        })

        ids[name] = uploaded.id
      } catch (err) {
        logger.error(err, '[SETTING_IMAGE_UPLOAD_ERROR]:')

        const message = err instanceof Error ? err.message : 'Upload failed'
        form.setError(name as Path<T>, { type: 'custom', message })
        toast.error(message)

        return null
      } finally {
        setProgress((prev) => {
          const next = { ...prev }
          delete next[name]
          return next
        })
      }
    }

    return ids
  }

  const handleSubmit = async (formValues: T) => {
    try {
      setIsUploading(true)
      const uploadedIds = await uploadStagedImages()
      setIsUploading(false)

      if (!uploadedIds) return

      //* ids of the files just uploaded take the place of the staged files
      Object.entries(uploadedIds).forEach(([name, id]) => form.setValue(name as Path<T>, id as PathValue<T, Path<T>>))
      setFiles({})

      //* each form passes its own key, so the value matches that key's schema
      const value = { ...formValues, ...uploadedIds }
      const response = await upsertSettingAction.executeAsync({ key, value } as unknown as UpsertSettingForm)
      const result = response?.data

      if (result?.error) {
        if (result.paths && result.paths.length > 0) {
          result.paths.forEach((path) => form.setError(path.field as Path<T>, { type: 'custom', message: path.message }))
        }

        toast.error(result.message)
        return
      }

      toast.success(result?.message)
      router.refresh()
    } catch (err) {
      setIsUploading(false)
      logger.error(err, '[SETTING_FORM_ERROR]:')
      toast.error('Something went wrong! Please try again later.')
    }
  }

  return { handleSubmit, isSaving: isUploading || upsertSettingAction.isExecuting, settingImages }
}
