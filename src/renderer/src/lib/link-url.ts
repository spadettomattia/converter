const ALLOWED_LINK_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:', 'mailto:'])

export const LINK_PROTOCOLS: ReadonlyArray<string> = ['http', 'https', 'mailto']

export function normalizeLinkUrl(input: string): string | null {
  const trimmed = input.trim()
  if (!trimmed) {
    return null
  }
  try {
    const parsed = new URL(trimmed)
    return ALLOWED_LINK_PROTOCOLS.has(parsed.protocol) ? trimmed : null
  } catch {
    return null
  }
}
