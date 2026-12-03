import { EventEmitter } from 'node:events'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { WebContents } from 'electron'
import { describe, expect, it, vi } from 'vitest'

import { guardWebContents } from './window-guards'

const FILE_PATH = resolve('out', 'renderer', 'index.html')
const RENDERER_URL = pathToFileURL(FILE_PATH).href
const NAVIGATION_EVENTS = ['will-navigate', 'will-redirect', 'will-frame-navigate'] as const

function setup(): {
  readonly contents: EventEmitter
  readonly setWindowOpenHandler: ReturnType<typeof vi.fn>
} {
  const contents = new EventEmitter()
  const setWindowOpenHandler = vi.fn()
  Object.assign(contents, { setWindowOpenHandler })
  guardWebContents(contents as unknown as WebContents, undefined, FILE_PATH)
  return { contents, setWindowOpenHandler }
}

function navigation(
  url: string,
  isMainFrame: boolean
): { url: string; isMainFrame: boolean; preventDefault: ReturnType<typeof vi.fn> } {
  return { url, isMainFrame, preventDefault: vi.fn() }
}

describe('guardWebContents', () => {
  it.each(NAVIGATION_EVENTS)('blocks a foreign main frame url on %s', (eventName) => {
    const { contents } = setup()
    const event = navigation('https://example.com/', true)

    contents.emit(eventName, event)

    expect(event.preventDefault).toHaveBeenCalledTimes(1)
  })

  it.each(NAVIGATION_EVENTS)('lets the renderer url through on %s', (eventName) => {
    const { contents } = setup()
    const event = navigation(RENDERER_URL, true)

    contents.emit(eventName, event)

    expect(event.preventDefault).not.toHaveBeenCalled()
  })

  it.each(NAVIGATION_EVENTS)('lets the srcdoc preview frame through on %s', (eventName) => {
    const { contents } = setup()
    const event = navigation('about:srcdoc', false)

    contents.emit(eventName, event)

    expect(event.preventDefault).not.toHaveBeenCalled()
  })

  it.each(NAVIGATION_EVENTS)('blocks a subframe navigating to a web url on %s', (eventName) => {
    const { contents } = setup()
    const event = navigation('https://example.com/', false)

    contents.emit(eventName, event)

    expect(event.preventDefault).toHaveBeenCalledTimes(1)
  })

  it('prevents every webview attachment', () => {
    const { contents } = setup()
    const event = { preventDefault: vi.fn() }

    contents.emit('will-attach-webview', event, {}, {})

    expect(event.preventDefault).toHaveBeenCalledTimes(1)
  })

  it('denies every window open', () => {
    const { setWindowOpenHandler } = setup()

    const handler = setWindowOpenHandler.mock.calls[0][0] as () => unknown

    expect(handler()).toEqual({ action: 'deny' })
  })
})
