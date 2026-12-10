import { z } from 'zod'
import type { Value } from 'platejs'

import { hasPendingUploads, isRichTextEmpty } from '@/lib/rich-text'

const valueSchema = z.custom<Value | null>((value) => value === null || Array.isArray(value), { message: 'Invalid content' })

export const richTextSchema = valueSchema.refine((value) => !hasPendingUploads(value), { message: 'Wait for uploads to finish' })

export function requiredRichTextSchema(message = 'Required') {
  return richTextSchema.refine((value) => !isRichTextEmpty(value), { message })
}

export const LINK_SCHEME_PATTERN = /^[a-z][a-z\d+.-]*:/i

const webLinkSchema = z.url({ protocol: /^https?$/, hostname: z.regexes.domain })
const emailLinkSchema = z.string().regex(/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/)
const phoneLinkSchema = z.string().regex(/^tel:\+?[\d\s()-]{3,}$/)

//* a link must be a real web address, email or phone, a bare domain gets https
export const richTextLinkSchema = z
  .string()
  .trim()
  .min(1, 'Enter a link')
  .transform((url) => (LINK_SCHEME_PATTERN.test(url) ? url : `https://${url}`))
  .pipe(z.union([webLinkSchema, emailLinkSchema, phoneLinkSchema], { error: 'Enter a valid link, like example.com' }))
