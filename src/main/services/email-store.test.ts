import { describe, expect, it } from 'vitest'

import { MAX_STORED_EMAILS } from '../../shared/limits'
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
      attachedImages: [],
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

  it('evicts the oldest email when the capacity is exceeded', () => {
    const store = createEmailStore(2)
    const first = store.add(parsedEmail('one'))
    const second = store.add(parsedEmail('two'))
    const third = store.add(parsedEmail('three'))

    expect(store.get(first)).toBeUndefined()
    expect(store.get(second)?.document.subject).toBe('two')
    expect(store.get(third)?.document.subject).toBe('three')
  })

  it('defaults to the shared stored emails limit', () => {
    const store = createEmailStore()
    const ids = Array.from({ length: MAX_STORED_EMAILS + 1 }, (_, index) =>
      store.add(parsedEmail(String(index)))
    )

    expect(store.get(ids[0])).toBeUndefined()
    expect(store.get(ids[1])).toBeDefined()
    expect(store.get(ids[MAX_STORED_EMAILS])).toBeDefined()
  })
})
