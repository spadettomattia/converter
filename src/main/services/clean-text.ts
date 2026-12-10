const UNSAFE_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x0000, 0x001f],
  [0x007f, 0x009f],
  [0x061c, 0x061c],
  [0x200b, 0x200b],
  [0x200e, 0x200f],
  [0x2028, 0x202e],
  [0x2060, 0x2069],
  [0xfeff, 0xfeff],
  [0xe0000, 0xe007f]
]

function isSafeCharacter(character: string): boolean {
  const code = character.codePointAt(0) ?? 0
  return !UNSAFE_RANGES.some(([from, to]) => code >= from && code <= to)
}

export function cleanText(value: string, maxLength: number): string {
  return Array.from(value).filter(isSafeCharacter).slice(0, maxLength).join('').trim()
}
