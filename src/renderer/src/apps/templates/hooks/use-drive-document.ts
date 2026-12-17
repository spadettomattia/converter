import { useEffect, useState } from 'react'

import type { EmailDocument } from '@shared/email'
import type { DriveDocument, DriveDocumentFailureReason } from '@shared/ipc'

import type { SourceBody } from '@renderer/apps/templates/components/fill/SourceSelectionPane'
import { sourceDocument } from '@renderer/lib/drive-source'
import { loadPdf, pdfPlainText } from '@renderer/lib/pdf-render'

export type DriveDocumentLoad =
  | { readonly status: 'loading' }
  | { readonly status: 'failed'; readonly reason: DriveDocumentFailureReason }
  | {
      readonly status: 'ready'
      readonly document: DriveDocument
      readonly source: EmailDocument
      readonly body: SourceBody
    }

type Loaded = { readonly key: string; readonly load: DriveDocumentLoad }

const LOADING: DriveDocumentLoad = { status: 'loading' }

export function useDriveDocument(fileId: string, attempt = 0): DriveDocumentLoad {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const key = `${fileId}:${attempt}`

  useEffect(() => {
    let cancelled = false
    let destroy = (): void => undefined
    const finish = (load: DriveDocumentLoad): void => {
      if (!cancelled) {
        setLoaded({ key: `${fileId}:${attempt}`, load })
      }
    }
    async function read(): Promise<void> {
      const result = await window.api.readDriveDocument({ fileId })
      if (!result.ok) {
        finish({ status: 'failed', reason: result.reason })
        return
      }
      const { document } = result
      const { content } = document
      if (content.kind === 'html') {
        finish({
          status: 'ready',
          document,
          source: sourceDocument(document, content),
          body: { kind: 'html', document: sourceDocument(document, content) }
        })
        return
      }
      const pdfLoad = loadPdf(content.data)
      destroy = pdfLoad.destroy
      const pdf = await pdfLoad.document
      const text = await pdfPlainText(pdf)
      finish({
        status: 'ready',
        document,
        source: sourceDocument(document, { html: '', text }),
        body: { kind: 'pdf', pdf }
      })
    }
    read().catch(() => finish({ status: 'failed', reason: 'unreadable' }))
    return () => {
      cancelled = true
      destroy()
    }
  }, [fileId, attempt])

  return loaded?.key === key ? loaded.load : LOADING
}
