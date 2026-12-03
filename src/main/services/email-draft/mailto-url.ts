const RFC3986_RESERVED_LEFT_BY_URI_COMPONENT = /[!'()*]/g

function percentEncode(character: string): string {
  return `%${character.charCodeAt(0).toString(16).toUpperCase()}`
}

export function mailtoUrl(subject: string): string {
  const encoded = encodeURIComponent(subject).replace(
    RFC3986_RESERVED_LEFT_BY_URI_COMPONENT,
    percentEncode
  )
  return `mailto:?subject=${encoded}`
}
