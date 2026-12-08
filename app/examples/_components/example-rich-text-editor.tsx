'use client'

import type { Value } from 'platejs'

import { BlockquotePlugin, BoldPlugin, H1Plugin, H2Plugin, H3Plugin, ItalicPlugin, UnderlinePlugin } from '@platejs/basic-nodes/react'
import { Plate, PlateContent, PlateElement, usePlateEditor, type PlateElementProps } from 'platejs/react'

const initialValue: Value = [
  {
    children: [{ text: 'Title' }],
    type: 'h3'
  },
  {
    children: [
      {
        children: [{ text: 'This is a quote.' }],
        type: 'p'
      }
    ],
    type: 'blockquote'
  },
  {
    children: [{ text: 'With some ' }, { bold: true, text: 'bold' }, { text: ' text for emphasis!' }],
    type: 'p'
  }
]

// Define element components
function H1Element(props: PlateElementProps) {
  return <PlateElement as='h1' {...props} />
}

function H2Element(props: PlateElementProps) {
  return <PlateElement as='h2' {...props} />
}

function H3Element(props: PlateElementProps) {
  return <PlateElement as='h3' {...props} />
}

function BlockquoteElement(props: PlateElementProps) {
  return (
    <PlateElement
      as='blockquote'
      style={{
        borderLeft: '2px solid #eee',
        marginLeft: 0,
        marginRight: 0,
        paddingLeft: '24px',
        color: '#666',
        fontStyle: 'italic'
      }}
      {...props}
    />
  )
}

export default function App() {
  const editor = usePlateEditor({
    plugins: [
      BoldPlugin,
      ItalicPlugin,
      UnderlinePlugin,
      H1Plugin.withComponent(H1Element),
      H2Plugin.withComponent(H2Element),
      H3Plugin.withComponent(H3Element),
      BlockquotePlugin.withComponent(BlockquoteElement)
    ],
    value: initialValue
  })

  return (
    <Plate editor={editor}>
      {/* You would typically add a toolbar here to toggle elements and marks */}
      <PlateContent style={{ padding: '16px 64px', minHeight: '100px' }} />
    </Plate>
  )
}
