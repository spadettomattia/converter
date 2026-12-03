import { describe, expect, it } from 'vitest'

import { createEmailStore } from './email-store'
import type { ParsedEmail } from './eml-parser'

function parsedEmail(subject: string): ParsedEmail {
  return {
    document: {
      subject,
      from: null,
      to: [],
      cc: [],
      date: null,
      html: '',
      text: '',
      attachments: [],
      hasBlockedRemoteImages: false
    },
    attachments: []
  }
}

describe('createEmailStore', () => {
  it('returns a unique id per added email and retrieves it', () => {
    const store = createEmailStore()
    const first = store.add(parsedEmail('one'))
    const second = store.add(parsedEmail('two'))

    expect(first).not.toBe(second)
    expect(store.get(first)?.document.subject).toBe('one')
    expect(store.get(second)?.document.subject).toBe('two')
  })

  it('returns undefined for an unknown id', () => {
    expect(createEmailStore().get('missing')).toBeUndefined()
  })

  it('removes an email and reports whether something was removed', () => {
    const store = createEmailStore()
    const id = store.add(parsedEmail('one'))

    expect(store.remove(id)).toBe(true)
    expect(store.get(id)).toBeUndefined()
    expect(store.remove(id)).toBe(false)
  })
})
