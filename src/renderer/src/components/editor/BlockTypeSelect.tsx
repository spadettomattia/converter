import type { Editor } from '@tiptap/react'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'

export type BlockType = 'paragraph' | 'h1' | 'h2' | 'h3'

type BlockOption = {
  value: BlockType
  label: string
}

const BLOCK_OPTIONS: readonly BlockOption[] = [
  { value: 'paragraph', label: 'Paragrafo' },
  { value: 'h1', label: 'Titolo 1' },
  { value: 'h2', label: 'Titolo 2' },
  { value: 'h3', label: 'Titolo 3' }
]

const HEADING_LEVELS = { h1: 1, h2: 2, h3: 3 } as const

type BlockTypeSelectProps = {
  editor: Editor
  value: BlockType
}

function applyBlockType(editor: Editor, blockType: BlockType): void {
  const chain = editor.chain().focus()
  if (blockType === 'paragraph') {
    chain.setParagraph().run()
    return
  }
  chain.setHeading({ level: HEADING_LEVELS[blockType] }).run()
}

export function BlockTypeSelect({ editor, value }: BlockTypeSelectProps): React.JSX.Element {
  return (
    <Select value={value} onValueChange={(next) => applyBlockType(editor, next as BlockType)}>
      <SelectTrigger
        className="w-[7.5rem]"
        aria-label="Tipo di blocco"
        data-testid="toolbar-block-type"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {BLOCK_OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
