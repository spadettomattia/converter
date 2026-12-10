import { describe, expect, it } from 'vitest'

import { accessOf } from './drive-access'

const NO_ACCESS = {
  people: [],
  anyoneWithLink: false,
  canShare: false,
  canTrash: false,
  canRename: false
}

describe('accessOf', () => {
  it('gives no access details with safe defaults', () => {
    expect(accessOf({ id: 'a' })).toEqual(NO_ACCESS)
  })

  it('lists the people of my item without me, keeping the Drive order', () => {
    const access = accessOf({
      ownedByMe: true,
      permissions: [
        { id: 'me', type: 'user', role: 'owner', displayName: 'Io' },
        { id: 'p1', type: 'user', role: 'writer', displayName: 'Anna' },
        { id: 'p2', type: 'group', role: 'reader', emailAddress: 'team@example.com' },
        { id: 'p3', type: 'domain', role: 'reader', domain: 'example.com' }
      ],
      capabilities: { canShare: true, canTrash: true, canRename: true }
    })

    expect(access).toEqual({
      people: ['Anna', 'team@example.com', 'example.com'],
      anyoneWithLink: false,
      canShare: true,
      canTrash: true,
      canRename: true
    })
  })

  it('puts the owner first when the item is not mine', () => {
    const access = accessOf({
      ownedByMe: false,
      owners: [{ displayName: 'Bruno' }],
      permissions: [
        { id: 'p1', type: 'user', role: 'reader', displayName: 'Carla' },
        { id: 'owner', type: 'user', role: 'owner', displayName: 'Bruno' },
        { id: 'p2', type: 'user', role: 'writer', displayName: 'Dario' }
      ]
    })

    expect(access.people).toEqual(['Bruno', 'Carla', 'Dario'])
  })

  it('reads the owner from the permissions when Drive sends no owners', () => {
    const access = accessOf({
      ownedByMe: false,
      permissions: [
        { id: 'p1', type: 'user', role: 'reader', displayName: 'Carla' },
        { id: 'owner', type: 'user', role: 'owner', emailAddress: 'bruno@example.com' }
      ]
    })

    expect(access.people).toEqual(['bruno@example.com', 'Carla'])
  })

  it('reports link access and skips deleted, anonymous and nameless permissions', () => {
    const access = accessOf({
      ownedByMe: true,
      permissions: [
        { id: 'anyoneWithLink', type: 'anyone', role: 'reader' },
        { id: 'p1', type: 'user', role: 'reader', displayName: 'Ex', deleted: true },
        { id: 'p2', type: 'user', role: 'reader' },
        { id: 'p3', type: 'user', role: 'reader', displayName: 'Anna' },
        { id: 'p4', type: 'user', role: 'commenter', displayName: 'Anna' }
      ]
    })

    expect(access).toMatchObject({ people: ['Anna'], anyoneWithLink: true })
  })

  it('shows only the owner when Drive leaves out the permissions', () => {
    expect(
      accessOf({ ownedByMe: false, owners: [{ displayName: 'Bruno' }], capabilities: null })
    ).toEqual({ ...NO_ACCESS, people: ['Bruno'] })
    expect(accessOf({ ownedByMe: true, owners: [{ displayName: 'Io' }] })).toEqual(NO_ACCESS)
  })
})
