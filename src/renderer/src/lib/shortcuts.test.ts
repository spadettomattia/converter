import { isMacPlatform, shortcutLabel } from './shortcuts'

describe('shortcutLabel', () => {
  it('uses Ctrl on Windows', () => {
    expect(shortcutLabel('undo', 'Win32')).toBe('Ctrl+Z')
    expect(shortcutLabel('redo', 'Win32')).toBe('Ctrl+Y')
    expect(shortcutLabel('zoom-fit', 'Win32')).toBe('Ctrl 0')
  })

  it('uses the Command key on macOS', () => {
    expect(shortcutLabel('undo', 'MacIntel')).toBe('⌘Z')
    expect(shortcutLabel('redo', 'MacIntel')).toBe('⇧⌘Z')
    expect(shortcutLabel('zoom-in', 'MacIntel')).toBe('⌘ +')
  })
})

describe('isMacPlatform', () => {
  it.each([
    ['MacIntel', true],
    ['Macintosh', true],
    ['Win32', false],
    ['Linux x86_64', false],
    ['', false]
  ])('%s → %s', (platform, expected) => {
    expect(isMacPlatform(platform)).toBe(expected)
  })
})
