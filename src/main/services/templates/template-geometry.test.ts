import { describe, expect, it } from 'vitest'

import type { TemplatePage } from '../../../shared/template'
import { toPdfPoint, toVisiblePoint, toVisibleRect } from './template-geometry'

const PORTRAIT: TemplatePage = { width: 600, height: 800, originX: 0, originY: 0, rotation: 0 }
const CROPPED: TemplatePage = { width: 600, height: 800, originX: 20, originY: 30, rotation: 0 }

function turned(rotation: 90 | 180 | 270): TemplatePage {
  const quarter = rotation !== 180
  return {
    width: quarter ? 800 : 600,
    height: quarter ? 600 : 800,
    originX: 20,
    originY: 30,
    rotation
  }
}

describe('toPdfPoint', () => {
  it('flips the vertical axis of an unrotated page', () => {
    expect(toPdfPoint(PORTRAIT, { x: 0, y: 0 })).toEqual({ x: 0, y: 800 })
    expect(toPdfPoint(PORTRAIT, { x: 100, y: 200 })).toEqual({ x: 100, y: 600 })
  })

  it('moves the point by the origin of the crop box', () => {
    expect(toPdfPoint(CROPPED, { x: 100, y: 200 })).toEqual({ x: 120, y: 630 })
  })

  it('maps the visible corners of a page turned clockwise by a quarter', () => {
    const page = turned(90)

    expect(toPdfPoint(page, { x: 0, y: 0 })).toEqual({ x: 20, y: 30 })
    expect(toPdfPoint(page, { x: 800, y: 0 })).toEqual({ x: 20, y: 830 })
    expect(toPdfPoint(page, { x: 0, y: 600 })).toEqual({ x: 620, y: 30 })
  })

  it('maps the visible corners of a page turned upside down', () => {
    const page = turned(180)

    expect(toPdfPoint(page, { x: 0, y: 0 })).toEqual({ x: 620, y: 30 })
    expect(toPdfPoint(page, { x: 600, y: 800 })).toEqual({ x: 20, y: 830 })
  })

  it('maps the visible corners of a page turned clockwise by three quarters', () => {
    const page = turned(270)

    expect(toPdfPoint(page, { x: 0, y: 0 })).toEqual({ x: 620, y: 830 })
    expect(toPdfPoint(page, { x: 800, y: 0 })).toEqual({ x: 620, y: 30 })
    expect(toPdfPoint(page, { x: 0, y: 600 })).toEqual({ x: 20, y: 830 })
  })
})

describe('toVisiblePoint', () => {
  it.each([0, 90, 180, 270] as const)(
    'undoes toPdfPoint on a page turned by %i degrees',
    (rotation) => {
      const page = rotation === 0 ? CROPPED : turned(rotation)
      const visible = { x: 123, y: 456 }

      expect(toVisiblePoint(page, toPdfPoint(page, visible))).toEqual(visible)
    }
  )
})

describe('toVisibleRect', () => {
  it('turns a PDF rectangle into a visible one with its top left corner first', () => {
    expect(toVisibleRect(CROPPED, { x: 120, y: 630, width: 200, height: 20 })).toEqual({
      x: 100,
      y: 180,
      width: 200,
      height: 20
    })
  })

  it('swaps width and height on a page turned by a quarter', () => {
    const page = turned(90)
    const visible = { x: 100, y: 200, width: 150, height: 20 }
    const corner = toPdfPoint(page, { x: visible.x, y: visible.y })
    const opposite = toPdfPoint(page, {
      x: visible.x + visible.width,
      y: visible.y + visible.height
    })
    const pdf = {
      x: Math.min(corner.x, opposite.x),
      y: Math.min(corner.y, opposite.y),
      width: Math.abs(corner.x - opposite.x),
      height: Math.abs(corner.y - opposite.y)
    }

    expect(pdf.width).toBe(20)
    expect(toVisibleRect(page, pdf)).toEqual(visible)
  })
})
