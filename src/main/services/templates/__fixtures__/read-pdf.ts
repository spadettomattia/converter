import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import { getDocument, OPS, Util } from 'pdfjs-dist/legacy/build/pdf.mjs'

const PDFJS_ROOT = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'))
const STANDARD_FONTS = `${PDFJS_ROOT.replaceAll('\\', '/')}/standard_fonts/`

export type VisibleText = {
  readonly text: string
  readonly x: number
  readonly y: number
  readonly size: number
  readonly upright: boolean
}

export type PageReading = {
  readonly texts: ReadonlyArray<VisibleText>
  readonly pathCount: number
}

const UPRIGHT_TOLERANCE = 0.01

export async function readPdfPages(data: Uint8Array): Promise<ReadonlyArray<PageReading>> {
  const task = getDocument({
    data: new Uint8Array(data),
    standardFontDataUrl: STANDARD_FONTS
  })
  const doc = await task.promise
  const pages: PageReading[] = []
  for (let number = 1; number <= doc.numPages; number += 1) {
    const page = await doc.getPage(number)
    const viewport = page.getViewport({ scale: 1 })
    const content = await page.getTextContent()
    const texts = content.items.flatMap((item) => {
      if (!('str' in item) || item.str.length === 0) {
        return []
      }
      const [a, b, , , x, y] = Util.transform(viewport.transform, item.transform)
      const size = Math.hypot(a, b)
      return [{ text: item.str, x, y, size, upright: a > 0 && Math.abs(b) < UPRIGHT_TOLERANCE }]
    })
    const operators = await page.getOperatorList()
    const pathCount = operators.fnArray.filter((op) => op === OPS.constructPath).length
    pages.push({ texts, pathCount })
  }
  await task.destroy()
  return pages
}
