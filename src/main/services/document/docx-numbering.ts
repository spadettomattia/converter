import { AlignmentType, LevelFormat, type ILevelsOptions, type NumberingDefinition } from 'docx'

export const BULLET_REFERENCE = 'bullet-list'

const LEVEL_COUNT = 9
const LEVEL_INDENT_TWIPS = 720
const HANGING_TWIPS = 360
const BULLET_SYMBOLS = ['•', '◦', '▪']

export type ListRegistry = {
  readonly orderedReference: (start: number) => string
  readonly nextInstance: () => number
  readonly definitions: () => NumberingDefinition[]
}

const levelIndent = (level: number): ILevelsOptions['style'] => ({
  paragraph: {
    indent: { left: LEVEL_INDENT_TWIPS * (level + 1), hanging: HANGING_TWIPS }
  }
})

function bulletLevels(): ILevelsOptions[] {
  return Array.from({ length: LEVEL_COUNT }, (_, level) => ({
    level,
    format: LevelFormat.BULLET,
    text: BULLET_SYMBOLS[level % BULLET_SYMBOLS.length],
    alignment: AlignmentType.LEFT,
    style: levelIndent(level)
  }))
}

function orderedLevels(start: number): ILevelsOptions[] {
  return Array.from({ length: LEVEL_COUNT }, (_, level) => ({
    level,
    format: LevelFormat.DECIMAL,
    text: `%${level + 1}.`,
    start,
    alignment: AlignmentType.LEFT,
    style: levelIndent(level)
  }))
}

export function createListRegistry(): ListRegistry {
  const starts = new Set<number>()
  let instance = 0

  return {
    orderedReference: (start) => {
      starts.add(start)
      return `ordered-list-${start}`
    },
    nextInstance: () => {
      instance += 1
      return instance
    },
    definitions: () => [
      { reference: BULLET_REFERENCE, levels: bulletLevels() },
      ...[...starts].map((start) => ({
        reference: `ordered-list-${start}`,
        levels: orderedLevels(start)
      }))
    ]
  }
}
