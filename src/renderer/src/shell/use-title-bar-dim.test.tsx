import { render, waitFor } from '@testing-library/react'

import { installMockApi } from '@renderer/test/mock-api'

import { useTitleBarDim } from './use-title-bar-dim'

function Probe(): null {
  useTitleBarDim()
  return null
}

describe('useTitleBarDim', () => {
  it('dims the window buttons while a dialog scrim is on screen', async () => {
    const api = installMockApi()
    render(<Probe />)
    const scrim = document.createElement('div')
    scrim.dataset.slot = 'dialog-overlay'

    document.body.append(scrim)
    await waitFor(() => expect(api.dimTitleBar).toHaveBeenLastCalledWith(true))
    scrim.remove()

    await waitFor(() => expect(api.dimTitleBar).toHaveBeenLastCalledWith(false))
    expect(api.dimTitleBar).toHaveBeenCalledTimes(2)
  })
})
