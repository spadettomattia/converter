import { describe, expect, it } from 'vitest'

import {
  presentFolders,
  selectSection,
  sortFolders,
  toDriveFileItem,
  toDriveFolder
} from './drive-folders'
import type { DriveFile } from './drive-upload'

const file = (overrides: Partial<DriveFile> & { id: string }): DriveFile => ({
  name: overrides.id,
  ownedByMe: true,
  parents: ['rootid'],
  ...overrides
})

describe('toDriveFolder', () => {
  it('maps every field with safe defaults', () => {
    expect(toDriveFolder({ id: 'a', name: 'A' }, {})).toEqual({
      id: 'a',
      name: 'A',
      ownerName: null,
      ownedByMe: false,
      canAddChildren: false,
      lastUsedAt: null,
      modifiedTime: null,
      access: {
        people: [],
        anyoneWithLink: false,
        canShare: false,
        canTrash: false,
        canRename: false
      }
    })
  })

  it('describes who can see the folder and what I can do with it', () => {
    const folder = toDriveFolder(
      {
        id: 'a',
        name: 'A',
        ownedByMe: true,
        permissions: [
          { id: 'me', type: 'user', role: 'owner', displayName: 'Io' },
          { id: 'p1', type: 'user', role: 'reader', displayName: 'Anna' },
          { id: 'anyoneWithLink', type: 'anyone', role: 'reader' }
        ],
        capabilities: {
          canAddChildren: true,
          canShare: true,
          canTrash: true,
          canRename: true
        }
      },
      {}
    )
    expect(folder.access).toEqual({
      people: ['Anna'],
      anyoneWithLink: true,
      canShare: true,
      canTrash: true,
      canRename: true
    })
  })

  it('prefers the sharing user over the first owner and reads recents', () => {
    const folder = toDriveFolder(
      {
        id: 'a',
        name: 'A',
        ownedByMe: false,
        owners: [{ displayName: 'Owner' }],
        sharingUser: { displayName: 'Sharer' },
        capabilities: { canAddChildren: true },
        modifiedTime: '2026-01-01T00:00:00.000Z'
      },
      { a: '2026-02-02T00:00:00.000Z' }
    )
    expect(folder).toMatchObject({
      ownerName: 'Sharer',
      canAddChildren: true,
      lastUsedAt: '2026-02-02T00:00:00.000Z',
      modifiedTime: '2026-01-01T00:00:00.000Z'
    })
    expect(
      toDriveFolder({ id: 'b', name: 'B', owners: [{ displayName: 'Owner' }] }, {}).ownerName
    ).toBe('Owner')
  })
})

describe('selectSection', () => {
  const files = [
    file({ id: 'mine-top' }),
    file({ id: 'mine-child', parents: ['mine-top'] }),
    file({ id: 'shared-top', ownedByMe: false, parents: ['unknown-parent'] }),
    file({ id: 'shared-child', ownedByMe: false, parents: ['shared-top'] }),
    file({ id: 'orphan', ownedByMe: false, parents: undefined })
  ]

  it('keeps top-level folders owned by me', () => {
    expect(selectSection(files, 'mine').map((entry) => entry.id)).toEqual(['mine-top'])
  })

  it('keeps top-level folders owned by others', () => {
    expect(selectSection(files, 'shared').map((entry) => entry.id)).toEqual([
      'shared-top',
      'orphan'
    ])
  })
})

describe('sortFolders', () => {
  it('orders by last use desc, nulls last, then by Italian name collation', () => {
    const base = toDriveFolder({ id: 'x', name: 'x' }, {})
    const sorted = sortFolders([
      { ...base, id: '1', name: 'Zeta' },
      { ...base, id: '2', name: 'Èra' },
      { ...base, id: '3', name: 'Alfa', lastUsedAt: '2026-01-01T00:00:00.000Z' },
      { ...base, id: '4', name: 'Beta', lastUsedAt: '2026-03-01T00:00:00.000Z' },
      { ...base, id: '5', name: 'Eco' }
    ])
    expect(sorted.map((folder) => folder.id)).toEqual(['4', '3', '5', '2', '1'])
  })
})

describe('presentFolders', () => {
  it('drops entries without an id and sorts', () => {
    const result = presentFolders([{ name: 'no id' }, file({ id: 'b' }), file({ id: 'a' })], {})
    expect(result.map((folder) => folder.id)).toEqual(['a', 'b'])
  })
})

describe('toDriveFileItem', () => {
  it('maps the file with who can see it', () => {
    expect(
      toDriveFileItem({
        id: 'd',
        name: 'Verbale.pdf',
        mimeType: 'application/pdf',
        ownedByMe: false,
        shared: true,
        owners: [{ displayName: 'Bruno' }],
        capabilities: { canShare: false, canTrash: false, canRename: false }
      })
    ).toEqual({
      id: 'd',
      name: 'Verbale.pdf',
      mimeType: 'application/pdf',
      modifiedTime: null,
      ownedByMe: false,
      shared: true,
      access: {
        people: ['Bruno'],
        anyoneWithLink: false,
        canShare: false,
        canTrash: false,
        canRename: false
      }
    })
  })
})
