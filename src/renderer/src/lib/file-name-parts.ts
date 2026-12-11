export type FileNamePart =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'token'; readonly token: string }

export type NumberingStyle = {
  readonly digits: number
  readonly withYear: boolean
}

const TOKEN = /(\{[^{}]+\})/
const SIMPLE_NUMBERING = /^\{n(?::(\d))?\}(\/\{yyyy\})?$/

export function parseFileName(pattern: string): ReadonlyArray<FileNamePart> {
  return pattern
    .split(TOKEN)
    .map((piece) => piece.trim())
    .filter((piece) => piece !== '')
    .map((piece): FileNamePart =>
      TOKEN.test(piece) ? { kind: 'token', token: piece } : { kind: 'text', text: piece }
    )
}

export function joinFileName(parts: ReadonlyArray<FileNamePart>): string {
  return parts.map((part) => (part.kind === 'text' ? part.text : part.token)).join(' ')
}

export function numberingPattern({ digits, withYear }: NumberingStyle): string {
  const number = digits > 1 ? `{n:${digits}}` : '{n}'
  return withYear ? `${number}/{yyyy}` : number
}

export function readNumbering(pattern: string): NumberingStyle | null {
  const match = SIMPLE_NUMBERING.exec(pattern)
  if (!match) {
    return null
  }
  return { digits: Number(match[1] ?? 1), withYear: match[2] !== undefined }
}
