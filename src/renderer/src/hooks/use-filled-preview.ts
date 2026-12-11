import { useEffect, useState } from 'react'

import type { TemplatePreviewResult, TemplateValues } from '@shared/template'

import { loadPdf, type PDFDocumentProxy } from '@renderer/lib/pdf-render'

const PREVIEW_DELAY_MS = 400
const FILL_FAILED: TemplatePreviewResult = { ok: false, reason: 'failed' }

export type FilledPreview =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | {
      readonly status: 'ready'
      readonly pdf: PDFDocumentProxy
      readonly overflowFieldIds: ReadonlyArray<string>
      readonly invalidFieldIds: ReadonlyArray<string>
      readonly destroy: () => void
    }

async function renderFilled(templateId: string, values: TemplateValues): Promise<FilledPreview> {
  const result = await window.api.fillTemplate({ id: templateId, values }).catch(() => FILL_FAILED)
  if (!result.ok) {
    return { status: 'failed' }
  }
  const load = loadPdf(result.pdf)
  try {
    const pdf = await load.document
    return {
      status: 'ready',
      pdf,
      overflowFieldIds: result.overflowFieldIds,
      invalidFieldIds: result.invalidFieldIds,
      destroy: load.destroy
    }
  } catch {
    load.destroy()
    return { status: 'failed' }
  }
}

export function useFilledPreview(templateId: string, values: TemplateValues): FilledPreview {
  const [preview, setPreview] = useState<FilledPreview>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      void renderFilled(templateId, values).then((next) => {
        if (cancelled) {
          if (next.status === 'ready') {
            next.destroy()
          }
          return
        }
        setPreview(next)
      })
    }, PREVIEW_DELAY_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [templateId, values])

  useEffect(
    () => () => {
      if (preview.status === 'ready') {
        preview.destroy()
      }
    },
    [preview]
  )

  return preview
}
