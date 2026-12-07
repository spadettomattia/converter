import type { DriveSharingResult } from '@shared/ipc'

import {
  firstName,
  joinNames,
  shareWithEach,
  type Invitee,
  type Person
} from '@renderer/lib/share-people'
import { installMockApi, MOCK_FILE_SHARING } from '@renderer/test/mock-api'

const ANNA: Person = { email: 'anna@example.com', name: 'Anna Rossi' }
const LUCA: Person = { email: 'luca@example.org', name: null }
const MARTA: Person = { email: 'marta@example.com', name: 'Marta Bianchi' }

function as(person: Person, role: Invitee['role']): Invitee {
  return { ...person, role }
}

describe('joinNames', () => {
  it('joins names the Italian way', () => {
    expect(joinNames(['Anna'])).toBe('Anna')
    expect(joinNames(['Anna', 'Luca'])).toBe('Anna e Luca')
    expect(joinNames(['Anna', 'Luca', 'Marta'])).toBe('Anna, Luca e Marta')
  })
})

describe('firstName', () => {
  it('uses the first name or the email', () => {
    expect(firstName(ANNA)).toBe('Anna')
    expect(firstName(LUCA)).toBe('luca@example.org')
  })
})

describe('shareWithEach', () => {
  it('gives each person their own role, one after the other, with the Google email', async () => {
    const api = installMockApi()
    const people = [as(ANNA, 'reader'), as(LUCA, 'writer')]

    const outcome = await shareWithEach('folder-id-0001', people)

    expect(api.changeDriveSharing).toHaveBeenNthCalledWith(1, {
      action: 'add',
      fileId: 'folder-id-0001',
      email: 'anna@example.com',
      role: 'reader',
      notify: true
    })
    expect(api.changeDriveSharing).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ email: 'luca@example.org', role: 'writer' })
    )
    expect(outcome).toEqual({ shared: people, failed: [] })
  })

  it('keeps going after a refusal and explains it', async () => {
    const api = installMockApi()
    const refused: DriveSharingResult = { ok: false, reason: 'blocked-by-policy' }
    api.changeDriveSharing
      .mockResolvedValueOnce({ ok: true, sharing: MOCK_FILE_SHARING })
      .mockResolvedValueOnce(refused)
      .mockRejectedValueOnce(new Error('boom'))

    const outcome = await shareWithEach('folder-id-0001', [
      as(ANNA, 'writer'),
      as(LUCA, 'writer'),
      as(MARTA, 'reader')
    ])

    expect(outcome.shared).toEqual([as(ANNA, 'writer')])
    expect(outcome.failed).toEqual([
      {
        person: as(LUCA, 'writer'),
        message: 'La tua organizzazione non permette questa condivisione.'
      },
      { person: as(MARTA, 'reader'), message: 'Qualcosa non ha funzionato. Riprova.' }
    ])
  })

  it('learns the name Drive knows for a typed address', async () => {
    const api = installMockApi()
    api.changeDriveSharing.mockResolvedValueOnce({
      ok: true,
      sharing: {
        ...MOCK_FILE_SHARING,
        permissions: [
          {
            id: 'p-luca',
            kind: 'user',
            role: 'reader',
            email: 'luca@example.org',
            name: 'Luca Verdi',
            domain: null,
            inherited: false
          }
        ]
      }
    })

    const outcome = await shareWithEach('folder-id-0001', [as(LUCA, 'reader')])

    expect(outcome.shared).toEqual([
      as({ email: 'luca@example.org', name: 'Luca Verdi' }, 'reader')
    ])
  })
})
