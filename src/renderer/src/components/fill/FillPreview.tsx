import type { TemplateDefinition } from '@shared/template'

import { PdfPageView } from '@renderer/components/templates/PdfPageView'
import { Banner } from '@renderer/components/ui/banner'
import type { FilledPreview } from '@renderer/hooks/use-filled-preview'

const PREVIEW_WIDTH = 440

type FillPreviewProps = {
  template: TemplateDefinition
  preview: FilledPreview
}

export function FillPreview({ template, preview }: FillPreviewProps): React.JSX.Element {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col rounded-lg bg-surface-container">
      <div className="flex min-h-0 min-w-[200px] flex-1 flex-col items-center gap-4 overflow-y-auto px-4 py-5">
        {preview.status === 'loading' && (
          <p role="status" className="py-10 text-sm text-on-surface-variant">
            Sto preparando l&apos;anteprima…
          </p>
        )}
        {preview.status === 'failed' && (
          <Banner data-testid="fill-preview-error" className="self-stretch">
            Non riesco a mostrare l&apos;anteprima. I dati scritti restano: riprova tra poco.
          </Banner>
        )}
        {preview.status === 'ready' &&
          template.pages.map((page, pageIndex) => {
            const scale = PREVIEW_WIDTH / page.width
            return (
              <div
                key={pageIndex}
                data-testid={`fill-preview-page-${pageIndex}`}
                className="relative w-full shrink-0 rounded-[4px] bg-white shadow-[0_1px_3px_rgb(0_0_0/0.15)]"
                style={{ maxWidth: PREVIEW_WIDTH, aspectRatio: `${page.width} / ${page.height}` }}
              >
                <PdfPageView pdf={preview.pdf} pageIndex={pageIndex} scale={scale} />
              </div>
            )
          })}
      </div>
    </div>
  )
}
