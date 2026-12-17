import { describe, expect, it } from 'vitest'

import { applicationMenuPlan } from './app-menu'

describe('applicationMenuPlan', () => {
  it('removes the menu of the packaged Windows app', () => {
    expect(applicationMenuPlan('win32', true)).toEqual({ kind: 'none' })
  })

  it('keeps the default menu while developing on Windows', () => {
    expect(applicationMenuPlan('win32', false)).toEqual({ kind: 'keep-default' })
  })

  it('gives macOS the app, edit and window menus so Command shortcuts work', () => {
    const plan = applicationMenuPlan('darwin', true)

    expect(plan.kind).toBe('template')
    const roles =
      plan.kind === 'template' ? plan.template.map((item) => item.role ?? item.label) : []
    expect(roles).toEqual(['appMenu', 'editMenu', 'Vista', 'windowMenu'])
  })

  it('leaves developer tools out of the packaged macOS menu', () => {
    const plan = applicationMenuPlan('darwin', true)
    const view = plan.kind === 'template' ? plan.template[2].submenu : undefined

    expect(view).toEqual([{ role: 'togglefullscreen' }])
  })
})
