import type { EmailAddress, EmailDocument } from '../../../shared/email'

export const MAX_PROPERTY_BYTES = 124

const SOURCE_KEY = 'source'
const SOURCE_EMAIL = 'email'
const SUBJECT_KEY = 'subject'
const FROM_NAME_KEY = 'fromName'
const FROM_ADDRESS_KEY = 'fromAddress'
const DATE_KEY = 'date'

export type EmailProperties = {
  readonly subject: string
  readonly from: EmailAddress | null
  readonly date: string | null
}

type EmailSource = Pick<EmailDocument, 'subject' | 'from' | 'date'>

function fitted(key: string, value: string): string {
  const room = MAX_PROPERTY_BYTES - Buffer.byteLength(key, 'utf8')
  let result = ''
  for (const character of value) {
    if (Buffer.byteLength(result + character, 'utf8') > room) {
      break
    }
    result += character
  }
  return result.trim()
}

function validDate(value: string | undefined): string | null {
  return value && !Number.isNaN(new Date(value).getTime()) ? value : null
}

export function emailAppProperties(email: EmailSource): Readonly<Record<string, string>> {
  const entries: ReadonlyArray<readonly [string, string]> = [
    [SOURCE_KEY, SOURCE_EMAIL],
    [SUBJECT_KEY, email.subject],
    [FROM_NAME_KEY, email.from?.name ?? ''],
    [FROM_ADDRESS_KEY, email.from?.address ?? ''],
    [DATE_KEY, validDate(email.date ?? undefined) ?? '']
  ]
  return Object.fromEntries(
    entries
      .map(([key, value]) => [key, fitted(key, value)] as const)
      .filter(([key, value]) => key === SUBJECT_KEY || value !== '')
  )
}

export function readEmailProperties(
  properties: Readonly<Record<string, string>> | null | undefined
): EmailProperties | null {
  if (properties?.[SOURCE_KEY] !== SOURCE_EMAIL) {
    return null
  }
  const name = properties[FROM_NAME_KEY] ?? ''
  const address = properties[FROM_ADDRESS_KEY] ?? ''
  return {
    subject: properties[SUBJECT_KEY] ?? '',
    from: name || address ? { name, address } : null,
    date: validDate(properties[DATE_KEY])
  }
}
