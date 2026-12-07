import type { DriveItemAccess, DrivePermission, DriveSharing } from '@shared/ipc'

import { accessSentence, describeAccess, itemAccessText } from './folder-access'

function person(
  id: string,
  role: DrivePermission['role'],
  name: string | null,
  overrides: Partial<DrivePermission> = {}
): DrivePermission {
  return {
    id,
    kind: 'user',
    role,
    email: `${id}@example.com`,
    name,
    domain: null,
    inherited: false,
    ...overrides
  }
}

function sharing(permissions: ReadonlyArray<DrivePermission>): DriveSharing {
  return { fileId: 'folder-1', name: 'Condominio', isFolder: true, canShare: true, permissions }
}

describe('describeAccess', () => {
  it('separates the owner, the other people and the link', () => {
    const access = describeAccess(
      sharing([
        person('owner', 'owner', 'Studio Bianchi'),
        person('mario', 'writer', 'Mario Rossi'),
        person('anna', 'reader', null),
        person('link', 'reader', null, { kind: 'anyone', email: null })
      ])
    )

    expect(access).toEqual({
      owner: 'Studio Bianchi',
      people: ['Mario Rossi', 'anna@example.com'],
      link: true
    })
  })

  it('has no owner name when Drive does not return one', () => {
    expect(describeAccess(sharing([])).owner).toBeNull()
  })
})

describe('accessSentence', () => {
  it('says only you see your own private folder', () => {
    expect(accessSentence({ owner: 'Io', people: [], link: false }, true)).toBe('La vedi solo tu')
  })

  it('lists who else sees your folder', () => {
    expect(accessSentence({ owner: 'Io', people: ['Mario', 'Anna'], link: false }, true)).toBe(
      'La vedono anche Mario e Anna'
    )
  })

  it('names the owner of a folder shared with you', () => {
    expect(
      accessSentence({ owner: 'Studio Bianchi', people: ['Mario', 'Anna'], link: true }, false)
    ).toBe('Di Studio Bianchi, la vedono anche Mario, Anna e chiunque abbia il link')
  })

  it('falls back when the owner is unknown', () => {
    expect(accessSentence({ owner: null, people: [], link: false }, false)).toBe(
      'Condivisa con te da un altro utente'
    )
  })
})

describe('itemAccessText', () => {
  const access = (people: ReadonlyArray<string>, anyoneWithLink = false): DriveItemAccess => ({
    people,
    anyoneWithLink,
    canShare: true,
    canTrash: true
  })

  it('says only you see an item nobody else can open', () => {
    expect(itemAccessText(access([]), true)).toBe('Solo tu')
  })

  it('lists who else sees your item, with the link last', () => {
    expect(itemAccessText(access(['Mario Rossi', 'Anna'], true), true)).toBe(
      'Anche Mario Rossi, Anna e chiunque abbia il link'
    )
  })

  it('shortens long lists', () => {
    expect(itemAccessText(access(['A', 'B', 'C', 'D']), true)).toBe('Anche A, B e altri 2')
  })

  it('names the owner of an item shared with you first', () => {
    expect(itemAccessText(access(['Studio Bianchi']), false)).toBe('Di Studio Bianchi')
    expect(itemAccessText(access(['Studio Bianchi', 'Mario']), false)).toBe(
      'Di Studio Bianchi, anche Mario'
    )
  })
})
