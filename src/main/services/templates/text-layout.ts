export type Measure = (text: string, size: number) => number

export type TextLayout = {
  readonly size: number
  readonly lines: ReadonlyArray<string>
  readonly overflow: boolean
}

const SIZE_STEP = 0.5
const ELLIPSIS = '…'
const SPACES = /[^\S\n]+/g
const ANY_SPACE = /\s+/g

function splitWord(word: string, width: number, size: number, measure: Measure): string[] {
  const pieces: string[] = []
  let current = ''
  for (const character of word) {
    if (current.length > 0 && measure(current + character, size) > width) {
      pieces.push(current)
      current = character
    } else {
      current += character
    }
  }
  return current.length > 0 ? [...pieces, current] : pieces
}

function wrapParagraph(paragraph: string, width: number, size: number, measure: Measure): string[] {
  const words = paragraph.split(' ').filter((word) => word.length > 0)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const candidate = current.length > 0 ? `${current} ${word}` : word
    if (measure(candidate, size) <= width) {
      current = candidate
      continue
    }
    if (current.length > 0) {
      lines.push(current)
    }
    const pieces = splitWord(word, width, size, measure)
    for (const piece of pieces.slice(0, -1)) {
      lines.push(piece)
    }
    current = pieces[pieces.length - 1] ?? ''
  }
  return current.length > 0 ? [...lines, current] : lines
}

export function wrapText(text: string, width: number, size: number, measure: Measure): string[] {
  return text
    .replace(SPACES, ' ')
    .split('\n')
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0)
    .flatMap((paragraph) => wrapParagraph(paragraph, width, size, measure))
}

function withEllipsis(line: string, width: number, size: number, measure: Measure): string {
  const characters = [...line]
  const cut = (count: number): string =>
    `${characters.slice(0, count).join('').trimEnd()}${ELLIPSIS}`
  let low = 0
  let high = characters.length
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (measure(cut(middle), size) <= width) {
      low = middle
    } else {
      high = middle - 1
    }
  }
  return cut(low)
}

function sizesFrom(maxSize: number, minSize: number): number[] {
  const steps = Math.floor((maxSize - minSize) / SIZE_STEP)
  const sizes = Array.from({ length: steps + 1 }, (_, index) => maxSize - index * SIZE_STEP)
  return sizes[sizes.length - 1] === minSize ? sizes : [...sizes, minSize]
}

export function fitSingleLine(
  text: string,
  width: number,
  maxSize: number,
  minSize: number,
  measure: Measure
): TextLayout {
  const line = text.replace(ANY_SPACE, ' ').trim()
  const size = sizesFrom(maxSize, minSize).find((candidate) => measure(line, candidate) <= width)
  if (size !== undefined) {
    return { size, lines: [line], overflow: false }
  }
  return { size: minSize, lines: [withEllipsis(line, width, minSize, measure)], overflow: true }
}

export function fitLines(
  text: string,
  width: number,
  lineCount: number,
  maxSize: number,
  minSize: number,
  measure: Measure
): TextLayout {
  for (const size of sizesFrom(maxSize, minSize)) {
    const lines = wrapText(text, width, size, measure)
    if (lines.length <= lineCount) {
      return { size, lines, overflow: false }
    }
  }
  const lines = wrapText(text, width, minSize, measure)
  const kept = lines.slice(0, lineCount)
  const last = withEllipsis(kept[kept.length - 1] ?? '', width, minSize, measure)
  return { size: minSize, lines: [...kept.slice(0, -1), last], overflow: true }
}
