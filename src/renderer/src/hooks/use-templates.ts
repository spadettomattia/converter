import { useCallback, useEffect, useRef, useState } from 'react'

import { MAX_TEMPLATE_PDF_BYTES } from '@shared/limits'
import type { TemplateImportResult, TemplateSummary } from '@shared/template'

export type Templates = {
  readonly templates: ReadonlyArray<TemplateSummary> | null
  readonly loading: boolean
  readonly failed: boolean
  readonly refresh: () => Promise<void>
  readonly importPdf: () => Promise<TemplateImportResult>
  readonly importPdfFile: (file: File) => Promise<TemplateImportResult>
  readonly remove: (id: string) => Promise<boolean>
  readonly duplicate: (id: string) => Promise<boolean>
}

const IMPORT_FAILED: TemplateImportResult = { ok: false, reason: 'failed' }

export function useTemplates(): Templates {
  const [templates, setTemplates] = useState<ReadonlyArray<TemplateSummary> | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const mounted = useRef(true)

  const refresh = useCallback(
    (): Promise<void> =>
      window.api
        .listTemplates()
        .then((result) => {
          if (mounted.current) {
            setFailed(!result.ok)
            if (result.ok) {
              setTemplates(result.templates)
            }
          }
        })
        .catch(() => {
          if (mounted.current) {
            setFailed(true)
          }
        })
        .finally(() => {
          if (mounted.current) {
            setLoading(false)
          }
        }),
    []
  )

  useEffect(() => {
    mounted.current = true
    void refresh()
    return () => {
      mounted.current = false
    }
  }, [refresh])

  const importPdf = useCallback(async (): Promise<TemplateImportResult> => {
    const result = await window.api.importTemplate().catch(() => IMPORT_FAILED)
    if (result.ok) {
      await refresh()
    }
    return result
  }, [refresh])

  const importPdfFile = useCallback(
    async (file: File): Promise<TemplateImportResult> => {
      if (file.size > MAX_TEMPLATE_PDF_BYTES) {
        return { ok: false, reason: 'too-large' }
      }
      const result = await file
        .arrayBuffer()
        .then((buffer) =>
          window.api.importTemplateFile({ name: file.name, data: new Uint8Array(buffer) })
        )
        .catch(() => IMPORT_FAILED)
      if (result.ok) {
        await refresh()
      }
      return result
    },
    [refresh]
  )

  const remove = useCallback(
    async (id: string): Promise<boolean> => {
      const result = await window.api.removeTemplate({ id }).catch(() => null)
      const removed = result?.ok === true || result?.reason === 'missing'
      if (removed) {
        await refresh()
      }
      return removed
    },
    [refresh]
  )

  const duplicate = useCallback(
    async (id: string): Promise<boolean> => {
      const result = await window.api.duplicateTemplate({ id }).catch(() => null)
      if (result?.ok) {
        await refresh()
      }
      return result?.ok === true
    },
    [refresh]
  )

  return { templates, loading, failed, refresh, importPdf, importPdfFile, remove, duplicate }
}
