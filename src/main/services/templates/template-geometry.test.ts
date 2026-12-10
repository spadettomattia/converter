import { describe, expect, it } from 'vitest'

import type { TemplatePage } from '../../../shared/template'
import { toPdfPoint } from './template-geometry'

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
