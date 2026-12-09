const FORBIDDEN_CHARACTERS = /[<>:"/\\|?*]/g
const LAST_CONTROL_CODE = 0x1f
const DELETE_CODE = 0x7f
const EDGE_DOTS_AND_SPACES = /^[. ]+|[. ]+$/g
const RESERVED_DEVICE_NAME = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i
const MAX_FILE_NAME_LENGTH = 120
const FALLBACK_FILE_NAME = 'documento'

function removeControlCharacters(value: string): string {
  return Array.from(value)
    .filter((character) => {
      const code = character.charCodeAt(0)
      return code > LAST_CONTROL_CODE && code !== DELETE_CODE
    })
    .join('')
}

export function safeFileName(subject: string, fallback: string = FALLBACK_FILE_NAME): string {
  const cleaned = removeControlCharacters(subject)
    .replace(FORBIDDEN_CHARACTERS, '')
    .replace(EDGE_DOTS_AND_SPACES, '')
    .slice(0, MAX_FILE_NAME_LENGTH)
    .replace(EDGE_DOTS_AND_SPACES, '')
  return cleaned === '' || RESERVED_DEVICE_NAME.test(cleaned) ? fallback : cleaned
}
