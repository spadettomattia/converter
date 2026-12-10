import type { TemplatePage } from '../../../shared/template'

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
