import { PdfPageView } from '@renderer/components/templates/PdfPageView'
import { useFilledPreview } from '@renderer/hooks/use-filled-preview'
import type { TemplateValues } from '@shared/template'

const THUMBNAIL_WIDTH = 316

type FormThumbnailProps = {
  templateId: string
  values: TemplateValues
  pageWidth: number
  pageHeight: number
}

export function FormThumbnail({
  templateId,
  values,
  pageWidth,
  pageHeight
}: FormThumbnailProps): React.JSX.Element {
  const preview = useFilledPreview(templateId, values)
  return (
    <div
      data-testid="form-thumbnail"
      data-status={preview.status}
      className="relative w-full shrink-0 overflow-hidden rounded-[4px] bg-white shadow-[0_1px_3px_rgb(0_0_0/0.15)]"
      style={{ aspectRatio: `${pageWidth} / ${pageHeight}` }}
    >
      {preview.status === 'ready' && (
        <PdfPageView pdf={preview.pdf} pageIndex={0} scale={THUMBNAIL_WIDTH / pageWidth} />
      )}
    </div>
  )
}
