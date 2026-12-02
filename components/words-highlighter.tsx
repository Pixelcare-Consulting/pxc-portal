'use client'

import Highlighter from 'react-highlight-words'

import { splitGlobalFilterKeywords } from '@/lib/data-table'

type WordsHighlighterProps = {
  value?: string | null
  highlight?: string
}

export function WordsHighlighter({ value, highlight }: WordsHighlighterProps) {
  if (!highlight) return <>{value}</>

  //! split the same way the search does, or `rey*gomera` is hunted for literally and never highlights
  const searchWords = splitGlobalFilterKeywords(highlight)

  if (searchWords.length === 0) return <>{value}</>

  return (
    <Highlighter
      searchWords={searchWords}
      autoEscape
      textToHighlight={value ?? ''}
      //* text keeps the foreground color, so a light highlight never washes the word out
      highlightClassName='bg-highlight/25 text-foreground font-medium dark:bg-highlight/40 rounded-sm px-0.5'
    />
  )
}
