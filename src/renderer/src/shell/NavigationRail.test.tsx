import { render, screen, within } from '@testing-library/react'

import { installMockApi } from '@renderer/test/mock-api'

import { NavigationRail } from './NavigationRail'

describe('NavigationRail', () => {
  it('marks with a dot the other tools where something is left unfinished', () => {
    installMockApi()
    render(
      <NavigationRail
        active="email"
        pending={['email', 'templates']}
        theme="system"
        onOpenApp={vi.fn()}
        onThemeChange={vi.fn()}
      />
    )

    expect(within(screen.getByTestId('nav-templates')).getByTestId('nav-pending')).toBeVisible()
    expect(within(screen.getByTestId('nav-email')).queryByTestId('nav-pending')).toBeNull()
    expect(within(screen.getByTestId('nav-drive')).queryByTestId('nav-pending')).toBeNull()
  })
})
