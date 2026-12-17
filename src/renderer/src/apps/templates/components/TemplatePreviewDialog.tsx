import { useEffect, useState } from 'react'

import type { TemplateDefinition, TemplatePreviewResult } from '@shared/template'

import { PdfPageView } from '@renderer/apps/templates/components/PdfPageView'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Dialog, DialogContent } from '@renderer/components/ui/dialog'
import { loadPdf, type PDFDocumentProxy } from '@renderer/lib/pdf-render'

const PREVIEW_WIDTH = 640
const PREVIEW_FAILED: TemplatePreviewResult = { ok: false, reason: 'failed' }

type Preview =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | {
      readonly status: 'ready'
      readonly pdf: PDFDocumentProxy
      readonly overflow: ReadonlyArray<string>
    }

type TemplatePreviewDialogProps = {
  template: TemplateDefinition
  onClose: () => void
}

function labelsOf(template: TemplateDefinition, ids: ReadonlyArray<string>): ReadonlyArray<string> {
  return template.fields.filter((field) => ids.includes(field.id)).map((field) => field.label)
}

function usePreview(template: TemplateDefinition): Preview {
  const [preview, setPreview] = useState<Preview>({ status: 'loading' })
  useEffect(() => {
    let cancelled = false
    let destroy = (): void => undefined
    void window.api
      .previewTemplate({ template })
      .catch(() => PREVIEW_FAILED)
      .then(async (result) => {
        if (!result.ok) {
          throw new Error(result.reason)
        }
        const load = loadPdf(result.pdf)
        destroy = load.destroy
        const pdf = await load.document
        const overflow = labelsOf(template, [...result.overflowFieldIds, ...result.invalidFieldIds])
        if (!cancelled) {
          setPreview({ status: 'ready', pdf, overflow })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreview({ status: 'failed' })
        }
      })
    return () => {
      cancelled = true
      destroy()
    }
  }, [template])
  return preview
}

export function TemplatePreviewDialog({
  template,
  onClose
}: TemplatePreviewDialogProps): React.JSX.Element {
  const preview = usePreview(template)

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title="Prova di stampa"
        icon="visibility"
        description="Il modulo compilato con valori di esempio: ogni campo mostra il suo nome."
        data-testid="template-preview-dialog"
        className="w-[720px]"
        actions={
          <Button variant="text" onClick={onClose}>
            Chiudi
          </Button>
        }
      >
        {preview.status === 'loading' && (
          <p role="status" className="py-10 text-center text-sm text-on-surface-variant">
            Sto preparando la prova…
          </p>
        )}
        {preview.status === 'failed' && (
          <Banner data-testid="template-preview-error">
            Non riesco a preparare la prova di stampa. Riprova tra poco.
          </Banner>
        )}
        {preview.status === 'ready' && (
          <div className="flex flex-col items-center gap-4">
            {preview.overflow.length > 0 && (
              <Banner data-testid="template-preview-overflow" className="self-stretch">
                {`Con l'esempio questi campi non ci stanno tutti: ${preview.overflow.join(', ')}. Allargali o riduci il carattere minimo.`}
              </Banner>
            )}
            {template.pages.map((page, pageIndex) => {
              const scale = PREVIEW_WIDTH / page.width
              return (
                <div
                  key={pageIndex}
                  data-testid={`template-preview-page-${pageIndex}`}
                  className="relative shrink-0 rounded-[4px] bg-white shadow-[0_1px_3px_rgb(0_0_0/0.15)]"
                  style={{ width: PREVIEW_WIDTH, height: page.height * scale }}
                >
                  <PdfPageView pdf={preview.pdf} pageIndex={pageIndex} scale={scale} />
                </div>
              )
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
