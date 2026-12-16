import { act, fireEvent, screen } from '@testing-library/react'

export function openRowMenu(menuTestId: string): HTMLElement {
  act(() => {
    fireEvent.keyDown(screen.getByTestId(`${menuTestId}-button`), { key: 'Enter' })
  })
  return screen.getByTestId(menuTestId)
}

export function chooseRowMenuItem(menuTestId: string, itemId: string): void {
  openRowMenu(menuTestId)
  fireEvent.click(screen.getByTestId(`${menuTestId}-${itemId}`))
}

export function rightClickRow(row: HTMLElement): HTMLElement | null {
  act(() => {
    fireEvent.contextMenu(row, { clientX: 20, clientY: 20 })
  })
  return row
}
