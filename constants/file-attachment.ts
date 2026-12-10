import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'

//* module names namespace stored objects and scope every query
export const FILE_ATTACHMENT_MODULES = { SETTINGS: 'settings', ACTIVITIES: 'activities' } as const

//* which permission guards uploads for each module
export const FILE_ATTACHMENT_MODULE_PERMISSIONS = {
  [FILE_ATTACHMENT_MODULES.SETTINGS]: PERMISSIONS_CODES.SETTINGS,
  [FILE_ATTACHMENT_MODULES.ACTIVITIES]: PERMISSIONS_CODES.ACTIVITIES
} as const

//* which action an upload needs, modules not listed need create
//* settings has no create, an image upload is part of editing it
//* an activity file is added while creating or editing it, so either action is enough
export const FILE_ATTACHMENT_MODULE_UPLOAD_ACTIONS: Partial<Record<string, string[]>> = {
  [FILE_ATTACHMENT_MODULES.SETTINGS]: [PERMISSIONS_ALLOWED_ACTIONS.EDIT],
  [FILE_ATTACHMENT_MODULES.ACTIVITIES]: [PERMISSIONS_ALLOWED_ACTIONS.CREATE, PERMISSIONS_ALLOWED_ACTIONS.EDIT]
}

export const FILE_ATTACHMENT_DISKS = { FS: 'fs' } as const

export const FILE_ATTACHMENT_MAX_SIZE_MB = 4
export const FILE_ATTACHMENT_MAX_FILES = 10
export const FILE_ATTACHMENT_MAX_CONCURRENT_UPLOADS = 3

//! the disk write runs inside the transaction, so the 5s prisma default is too short for a slow disk
export const FILE_ATTACHMENT_UPLOAD_TIMEOUT_MS = 20_000

//* each upload holds a connection while it writes, so give the pool room
export const FILE_ATTACHMENT_UPLOAD_MAX_WAIT_MS = 5_000

//* the client sends the type and the name, both are checked and they have to agree
export const FILE_ATTACHMENT_ACCEPTED_TYPE_EXTENSIONS: Record<string, string[]> = {
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
  'application/pdf': ['.pdf']
}

export const FILE_ATTACHMENT_ACCEPTED_TYPES = Object.keys(FILE_ATTACHMENT_ACCEPTED_TYPE_EXTENSIONS)
export const FILE_ATTACHMENT_ACCEPTED_EXTENSIONS = Object.values(FILE_ATTACHMENT_ACCEPTED_TYPE_EXTENSIONS).flat()

export const FILE_ATTACHMENT_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']

export type FileAttachmentLimitKind = 'image' | 'video' | 'audio' | 'file'

export type FileAttachmentLimit = {
  kind: FileAttachmentLimitKind
  label: string
  types: Record<string, string[]>
  maxSizeMb: number
}

//* the attachment tab rules, any module without its own limits uses these
export const DEFAULT_FILE_ATTACHMENT_LIMITS: FileAttachmentLimit[] = [
  {
    kind: 'image',
    label: 'Image',
    types: { 'image/png': ['.png'], 'image/jpeg': ['.jpg', '.jpeg'], 'image/webp': ['.webp'] },
    maxSizeMb: FILE_ATTACHMENT_MAX_SIZE_MB
  },
  { kind: 'file', label: 'File', types: { 'application/pdf': ['.pdf'] }, maxSizeMb: FILE_ATTACHMENT_MAX_SIZE_MB }
]

//* rich text editor uploads
export const EDITOR_FILE_ATTACHMENT_LIMITS: FileAttachmentLimit[] = [
  {
    kind: 'image',
    label: 'Image',
    types: { 'image/png': ['.png'], 'image/jpeg': ['.jpg', '.jpeg'], 'image/webp': ['.webp'], 'image/gif': ['.gif'] },
    maxSizeMb: 10
  },
  { kind: 'video', label: 'Video', types: { 'video/mp4': ['.mp4'], 'video/webm': ['.webm'] }, maxSizeMb: 100 },
  {
    kind: 'audio',
    label: 'Audio',
    types: {
      'audio/mpeg': ['.mp3'],
      'audio/wav': ['.wav'],
      'audio/x-wav': ['.wav'],
      'audio/ogg': ['.ogg'],
      'audio/mp4': ['.m4a'],
      'audio/x-m4a': ['.m4a']
    },
    maxSizeMb: 25
  },
  { kind: 'file', label: 'File', types: { 'application/pdf': ['.pdf'] }, maxSizeMb: 10 }
]

//* which limits apply to each module, modules not listed use the defaults
export const FILE_ATTACHMENT_MODULE_LIMITS: Partial<Record<string, FileAttachmentLimit[]>> = {
  [FILE_ATTACHMENT_MODULES.ACTIVITIES]: EDITOR_FILE_ATTACHMENT_LIMITS
}

export function getFileAttachmentLimits(moduleName: string) {
  return FILE_ATTACHMENT_MODULE_LIMITS[moduleName] ?? DEFAULT_FILE_ATTACHMENT_LIMITS
}

//* the type and the extension both have to match one limit
export function findFileAttachmentLimit(limits: FileAttachmentLimit[], file: { type: string; name: string }) {
  const dotIndex = file.name.lastIndexOf('.')
  const extension = dotIndex === -1 ? '' : file.name.slice(dotIndex).toLowerCase()

  return limits.find((limit) => limit.types[file.type]?.includes(extension))
}

export type FileAttachmentModule = (typeof FILE_ATTACHMENT_MODULES)[keyof typeof FILE_ATTACHMENT_MODULES]
export type FileAttachmentDisk = (typeof FILE_ATTACHMENT_DISKS)[keyof typeof FILE_ATTACHMENT_DISKS]
