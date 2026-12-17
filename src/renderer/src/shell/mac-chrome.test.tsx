import { render, screen } from '@testing-library/react'

import App from '@renderer/App'
import { installMockApi } from '@renderer/test/mock-api'

function renderOn(platform: string): void {
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform)
  installMockApi()
  render(<App />)
}

describe('window chrome', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('keeps the strip for the caption buttons on Windows', async () => {
    renderOn('Win32')

    expect(screen.getByTestId('title-bar')).toBeInTheDocument()
    expect(screen.getByTestId('rail-drag-area')).toHaveClass('h-16')
    expect(await screen.findByTestId('top-app-bar')).not.toHaveClass('[-webkit-app-region:drag]')
  })

  it('on macOS drops the empty strip and drags the window by the top app bar', async () => {
    renderOn('MacIntel')

    expect(screen.queryByTestId('title-bar')).not.toBeInTheDocument()
    expect(await screen.findByTestId('top-app-bar')).toHaveClass('[-webkit-app-region:drag]')
  })

  it('on macOS leaves room for the traffic lights above the logo', () => {
    renderOn('MacIntel')

    expect(screen.getByTestId('rail-drag-area')).toHaveClass('h-[76px]')
    expect(screen.getByTestId('rail-logo')).toHaveClass('size-8')
  })
})
