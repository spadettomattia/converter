const NUMBER_TOKEN = /\{n(?::(\d))?\}/g
const YEAR_TOKEN = /\{yyyy\}/g
const TOKEN = /(\{n(?::\d)?\}|\{yyyy\})/
const MAX_NUMBER_DIGITS = 9
const MAX_PARSED_LENGTH = 200
const ADJACENT_NUMBERS = /\{n(?::\d)?\}\{n(?::\d)?\}/

export function formatNumber(pattern: string, number: number, year: number): string {
  return pattern
    .replace(NUMBER_TOKEN, (_, digits?: string) =>
      String(number).padStart(Number(digits ?? 0), '0')
    )
    .replace(YEAR_TOKEN, String(year))
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function patternRegExp(pattern: string, year: number): RegExp | null {
  const parts = pattern.split(TOKEN)
  if (!parts.some((part) => part.startsWith('{n')) || ADJACENT_NUMBERS.test(pattern)) {
    return null
  }
  const source = parts
    .map((part) => {
      if (part.startsWith('{n')) {
        return `(\\d{1,${MAX_NUMBER_DIGITS}})`
      }
      return part === '{yyyy}' ? String(year) : escapeRegExp(part)
    })
    .join('')
  return new RegExp(`^${source}$`)
}

export function parseNumber(pattern: string, value: string, year: number): number | null {
  const text = value.trim()
  if (text.length > MAX_PARSED_LENGTH) {
    return null
  }
  const match = patternRegExp(pattern, year)?.exec(text)
  if (!match) {
    return null
  }
  const numbers = match.slice(1).map(Number)
  return numbers.every((number) => number === numbers[0]) ? numbers[0] : null
}
