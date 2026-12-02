import { createContext } from 'react'

//* images picked on a settings form, uploaded only when it saves
export type SettingImages = {
  //* staged file per field name
  files: Record<string, File>
  //* upload percent per field name while saving
  progress: Record<string, number>
  onStage: (name: string, file: File | null) => void
}

export const SettingImagesContext = createContext<SettingImages | null>(null)
