'use client'

import { LinkRules } from '@platejs/link'
import { LinkPlugin } from '@platejs/link/react'

import { LinkElement } from '@/components/ui/link-node'
import { LinkFloatingToolbar } from '@/components/ui/link-toolbar'
import { LINK_SCHEME_PATTERN, richTextLinkSchema } from '@/schema/rich-text'

export const LinkKit = [
  LinkPlugin.configure({
    inputRules: [
      LinkRules.markdown(),
      LinkRules.autolink({ variant: 'paste' }),
      LinkRules.autolink({ variant: 'space' }),
      LinkRules.autolink({ variant: 'break' })
    ],
    options: {
      //* only full links count, so typing a file name like notes.md is not turned into a link
      isUrl: (url: string) => LINK_SCHEME_PATTERN.test(url) && richTextLinkSchema.safeParse(url).success,
      //* a bare domain typed in the popup gets https
      transformInput: (url: string) => richTextLinkSchema.safeParse(url).data ?? url
    },
    render: {
      node: LinkElement,
      afterEditable: () => <LinkFloatingToolbar />
    }
  })
]
