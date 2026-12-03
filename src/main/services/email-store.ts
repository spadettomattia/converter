import type { ParsedEmail } from './eml-parser'

export interface EmailStore {
  add(parsed: ParsedEmail): string
  get(emailId: string): ParsedEmail | undefined
  remove(emailId: string): boolean
}

export function createEmailStore(): EmailStore {
  const emails = new Map<string, ParsedEmail>()

  return {
    add(parsed) {
      const emailId = crypto.randomUUID()
      emails.set(emailId, parsed)
      return emailId
    },
    get: (emailId) => emails.get(emailId),
    remove: (emailId) => emails.delete(emailId)
  }
}
