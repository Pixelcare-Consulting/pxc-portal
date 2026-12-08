import { MarkdownPlugin, remarkMdx } from '@platejs/markdown'
import { KEYS } from 'platejs'
import remarkEmoji from 'remark-emoji'
import remarkGfm from 'remark-gfm'

//* footnotes, math and mentions are left out for now
export const MarkdownKit = [
  MarkdownPlugin.configure({
    options: {
      plainMarks: [KEYS.suggestion, KEYS.comment],
      remarkPlugins: [remarkGfm, remarkEmoji as any, remarkMdx]
    }
  })
]
