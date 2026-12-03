import { MAX_STORED_EMAILS } from '../../shared/limits'
import type { ParsedEmail } from './eml-parser'

export interface EmailStore {
  add(parsed: ParsedEmail): string
  get(emailId: string): ParsedEmail | undefined
  remove(emailId: string): boolean
}

export function createEmailStore(capacity: number = MAX_STORED_EMAILS): EmailStore {
  const emails = new Map<string, ParsedEmail>()

  return {
    add(parsed) {
      const emailId = crypto.randomUUID()
      emails.set(emailId, parsed)
      while (emails.size > capacity) {
        const oldest = emails.keys().next()
        if (oldest.done) break
        emails.delete(oldest.value)
      }
      return emailId
    },
    get: (emailId) => emails.get(emailId),
    remove: (emailId) => emails.delete(emailId)
  }
}
