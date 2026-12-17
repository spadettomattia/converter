import { act, fireEvent, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { usePageZoom } from '@renderer/apps/templates/hooks/use-page-zoom'

describe('usePageZoom', () => {
  it('zooms with ctrl plus and minus and fits again with ctrl zero', () => {
    const { result } = renderHook(() => usePageZoom([595]))

    fireEvent.keyDown(window, { key: '+', ctrlKey: true })
    expect(result.current.scale).toBeCloseTo(1.2)
    expect(result.current.fitted).toBe(false)

    fireEvent.keyDown(window, { key: '0', ctrlKey: true })
    expect(result.current.fitted).toBe(true)
  })

  it('zooms with ctrl and the mouse wheel over the pages', () => {
    const { result } = renderHook(() => usePageZoom([595]))
    const viewport = document.createElement('div')
    act(() => result.current.setViewport(viewport))

    fireEvent.wheel(viewport, { deltaY: 100, ctrlKey: true })
    expect(result.current.scale).toBeCloseTo(1 / 1.2)

    fireEvent.wheel(viewport, { deltaY: 100 })
    expect(result.current.scale).toBeCloseTo(1 / 1.2)
  })
})
