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

function withoutField(values: TemplateValues, hiddenId: string | null): TemplateValues | null {
  if (!hiddenId || !(hiddenId in values)) {
    return null
  }
  return Object.fromEntries(Object.entries(values).filter(([id]) => id !== hiddenId))
}

async function renderFilled(
  templateId: string,
  values: TemplateValues,
  hiddenId: string | null
): Promise<FilledPreview> {
  const fill = (shown: TemplateValues): ReturnType<typeof window.api.fillTemplate> =>
    window.api.fillTemplate({ id: templateId, values: shown }).catch(() => FILL_FAILED)
  const hidden = withoutField(values, hiddenId)
  const [result, drawn] = await Promise.all([fill(values), hidden ? fill(hidden) : null])
  if (!result.ok || (drawn && !drawn.ok)) {
    return { status: 'failed' }
  }
  const load = loadPdf((drawn ?? result).pdf)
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

export function useFilledPreview(
  templateId: string,
  values: TemplateValues,
  hiddenId: string | null = null
): FilledPreview {
  const [preview, setPreview] = useState<FilledPreview>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      void renderFilled(templateId, values, hiddenId).then((next) => {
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
  }, [templateId, values, hiddenId])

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
