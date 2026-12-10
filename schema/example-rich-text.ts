import { z } from 'zod'

import { requiredRichTextSchema, richTextSchema } from '@/schema/rich-text'

export const exampleRichTextFormSchema = z.object({
  body: requiredRichTextSchema(),
  notes: richTextSchema
})

export type ExampleRichTextForm = z.infer<typeof exampleRichTextFormSchema>
