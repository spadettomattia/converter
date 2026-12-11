import type { TemplatePage, TemplateRect } from '../../../shared/template'

export type Point = {
  readonly x: number
  readonly y: number
}

export function toPdfPoint(page: TemplatePage, visible: Point): Point {
  const { originX, originY, rotation } = page
  switch (rotation) {
    case 90:
      return { x: originX + visible.y, y: originY + visible.x }
    case 180:
      return { x: originX + page.width - visible.x, y: originY + visible.y }
    case 270:
      return { x: originX + page.height - visible.y, y: originY + page.width - visible.x }
    default:
      return { x: originX + visible.x, y: originY + page.height - visible.y }
  }
}

export function toVisiblePoint(page: TemplatePage, pdf: Point): Point {
  const x = pdf.x - page.originX
  const y = pdf.y - page.originY
  switch (page.rotation) {
    case 90:
      return { x: y, y: x }
    case 180:
      return { x: page.width - x, y }
    case 270:
      return { x: page.width - y, y: page.height - x }
    default:
      return { x, y: page.height - y }
  }
}

export function toVisibleRect(page: TemplatePage, pdf: TemplateRect): TemplateRect {
  const corner = toVisiblePoint(page, { x: pdf.x, y: pdf.y })
  const opposite = toVisiblePoint(page, { x: pdf.x + pdf.width, y: pdf.y + pdf.height })
  return {
    x: Math.min(corner.x, opposite.x),
    y: Math.min(corner.y, opposite.y),
    width: Math.abs(corner.x - opposite.x),
    height: Math.abs(corner.y - opposite.y)
  }
}
