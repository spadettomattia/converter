import { useEffect, useState } from 'react'

import type { TemplateSummary } from '@shared/template'

import { PdfSourcePages } from '@renderer/apps/templates/components/fill/PdfSourcePages'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import {
  DocumentFrame,
  DocumentFrameBody,
  DocumentFrameTitle
} from '@renderer/components/ui/document-frame'
import { Icon } from '@renderer/components/ui/icon'
import { loadPdf, type PDFDocumentProxy } from '@renderer/lib/pdf-render'
import { templateDetail } from '@renderer/lib/template-messages'

type TemplatePdf =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | { readonly status: 'ready'; readonly pdf: PDFDocumentProxy }

type TemplateViewDialogProps = {
  template: TemplateSummary
  onFill: () => void
  onEdit: () => void
  onClose: () => void
}

const ignoreRoot = (): undefined => undefined

function useTemplatePdf(id: string): TemplatePdf {
  const [pdf, setPdf] = useState<TemplatePdf>({ status: 'loading' })
  useEffect(() => {
    let cancelled = false
    let destroy = (): void => undefined
    const read = async (): Promise<void> => {
      const result = await window.api.getTemplate({ id })
      if (!result.ok) {
        throw new Error(result.reason)
      }
      const load = loadPdf(result.pdf)
      destroy = load.destroy
      const document = await load.document
      if (!cancelled) {
        setPdf({ status: 'ready', pdf: document })
      }
    }
    read().catch(() => {
      if (!cancelled) {
        setPdf({ status: 'failed' })
      }
    })
    return () => {
      cancelled = true
      destroy()
    }
  }, [id])
  return pdf
}

export function TemplateViewDialog({
  template,
  onFill,
  onEdit,
  onClose
}: TemplateViewDialogProps): React.JSX.Element {
  const pdf = useTemplatePdf(template.id)

  return (
    <DocumentFrame
      testId="template-view"
      printTitle={template.name}
      onClose={onClose}
      actions={
        <>
          <Button variant="tonal" data-testid="template-view-edit" onClick={onEdit}>
            <Icon name="edit" size={20} />
            Modifica
          </Button>
          <Button variant="tertiary" data-testid="template-view-fill" onClick={onFill}>
            <Icon name="assignment" size={20} />
            Compila
          </Button>
        </>
      }
    >
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-8">
        <DocumentFrameBody>
          <DocumentFrameTitle className="text-[22px] leading-snug font-normal text-balance">
            {template.name}
          </DocumentFrameTitle>
          <p className="mt-1 text-sm text-on-surface-variant">{templateDetail(template)}</p>
          <div className="mt-4">
            {pdf.status === 'loading' && (
              <p role="status" className="py-10 text-center text-on-surface-variant">
                Sto aprendo il modello…
              </p>
            )}
            {pdf.status === 'failed' && (
              <Banner data-testid="template-view-error">
                Non riesco ad aprire il modello. Riprova tra poco.
              </Banner>
            )}
            {pdf.status === 'ready' && <PdfSourcePages pdf={pdf.pdf} onRoot={ignoreRoot} />}
          </div>
        </DocumentFrameBody>
      </div>
    </DocumentFrame>
  )
}
