import type { DriveItemAccess, DrivePermission, DriveSharing } from '@shared/ipc'

import {
  accessSentence,
  describeAccess,
  isSharedWithOthers,
  itemAccessFullText,
  itemAccessSegments,
  itemAccessText
} from './folder-access'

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
  const text = (value: { segments: ReadonlyArray<{ text: string }> }): string =>
    value.segments.map((segment) => segment.text).join('')

  it('says only you see your own private folder', () => {
    const sentence = accessSentence({ owner: 'Io', people: [], link: false }, true)
    expect(text(sentence)).toBe('la vedi solo tu')
    expect(sentence.shared).toBe(false)
  })

  it('lists every person who also sees your folder, names strong', () => {
    const sentence = accessSentence(
      { owner: 'Io', people: ['Mario Rossi', 'Luca', 'Anna'], link: false },
      true
    )
    expect(text(sentence)).toBe('la vedono anche: Mario Rossi, Luca e Anna')
    expect(sentence.segments[1]).toEqual({ text: 'Mario Rossi, Luca e Anna', strong: true })
    expect(sentence.shared).toBe(true)
  })

  it('names the owner of a folder shared with you', () => {
    const sentence = accessSentence(
      { owner: 'Studio Bianchi', people: ['Mario', 'Anna'], link: true },
      false
    )
    expect(text(sentence)).toBe(
      'è di Studio Bianchi; la vedono anche: Mario, Anna e chiunque abbia il link'
    )
  })

  it('names only the owner when nobody else sees it', () => {
    expect(text(accessSentence({ owner: 'Mario', people: [], link: false }, false))).toBe(
      'è di Mario'
    )
  })

  it('falls back when the owner is unknown', () => {
    expect(text(accessSentence({ owner: null, people: [], link: false }, false))).toBe(
      'è stata condivisa con te da un altro utente'
    )
  })
})

describe('itemAccessText', () => {
  const access = (people: ReadonlyArray<string>, anyoneWithLink = false): DriveItemAccess => ({
    people,
    anyoneWithLink,
    canShare: true,
    canTrash: true,
    canRename: true
  })

  it('says only you see an item nobody else can open', () => {
    expect(itemAccessText(access([]), true, 'folder')).toBe('Solo tu')
  })

  it('lists who else sees your item, with the link last', () => {
    expect(itemAccessText(access(['Mario Rossi', 'Anna'], true), true, 'folder')).toBe(
      'Anche Mario Rossi, Anna e chiunque abbia il link'
    )
    expect(itemAccessText(access(['Mario Rossi']), true, 'file')).toBe('Anche Mario Rossi')
  })

  it('shortens long lists but keeps them whole in the full text', () => {
    const people = ['Mario Rossi', 'Luca', 'C', 'D']
    expect(itemAccessText(access(people), true, 'folder')).toBe('Anche Mario Rossi, Luca e altri 2')
    expect(itemAccessFullText(access(people), true, 'folder')).toBe(
      'Anche Mario Rossi, Luca, C e D'
    )
  })

  it('names the owner of an item shared with you first', () => {
    expect(itemAccessText(access(['Studio Bianchi']), false, 'folder')).toBe('Di Studio Bianchi')
    expect(itemAccessText(access(['Studio Bianchi', 'Mario']), false, 'file')).toBe(
      'Di Studio Bianchi, anche Mario'
    )
  })

  it('falls back to a generic sentence when the owner is unknown', () => {
    expect(itemAccessText(access([]), false, 'folder')).toBe('Condivisa con te')
    expect(itemAccessText(access([]), false, 'file')).toBe('Condiviso con te')
  })
})

describe('itemAccessSegments', () => {
  const access = (people: ReadonlyArray<string>): DriveItemAccess => ({
    people,
    anyoneWithLink: false,
    canShare: true,
    canTrash: true,
    canRename: true
  })

  it('marks only the names as strong', () => {
    expect(itemAccessSegments(access(['Mario', 'Luca']), true, 'folder')).toEqual([
      { text: 'Anche ', strong: false },
      { text: 'Mario e Luca', strong: true }
    ])
  })
})

describe('isSharedWithOthers', () => {
  const access = (people: ReadonlyArray<string>, anyoneWithLink = false): DriveItemAccess => ({
    people,
    anyoneWithLink,
    canShare: true,
    canTrash: true,
    canRename: true
  })

  it('ignores the owner of an item shared with you', () => {
    expect(isSharedWithOthers(access(['Studio']), false)).toBe(false)
    expect(isSharedWithOthers(access(['Studio', 'Mario']), false)).toBe(true)
  })

  it('counts people and the public link on your own items', () => {
    expect(isSharedWithOthers(access([]), true)).toBe(false)
    expect(isSharedWithOthers(access(['Mario']), true)).toBe(true)
    expect(isSharedWithOthers(access([], true), true)).toBe(true)
  })
})
