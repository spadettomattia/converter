import { useState } from 'react'

import { isFileAttachment } from '@shared/attachments'
import type { AttachedImage, AttachmentMeta } from '@shared/email'
import type { OpenAttachmentResult } from '@shared/ipc'

import { AttachmentRow } from '@renderer/components/AttachmentRow'
import { ImagePreviewDialog } from '@renderer/components/ImagePreviewDialog'
import { Banner } from '@renderer/components/ui/banner'
import { Switch } from '@renderer/components/ui/switch'

type AttachmentsSectionProps = {
  emailId: string
  attachments: ReadonlyArray<AttachmentMeta>
  attachedImages: ReadonlyArray<AttachedImage>
  included: boolean
  onIncludedChange: (value: boolean) => void
}

type Preview = { readonly name: string; readonly src: string }

const BLOCKED_REASON = 'blocked'

function openErrorMessage(filename: string, result: OpenAttachmentResult | null): string {
  return result && !result.ok && result.reason === BLOCKED_REASON
    ? `«${filename}» non si apre da qui per sicurezza.`
    : `Non riesco ad aprire «${filename}». Riprova.`
}

export function AttachmentsSection({
  emailId,
  attachments,
  attachedImages,
  included,
  onIncludedChange
}: AttachmentsSectionProps): React.JSX.Element {
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [openError, setOpenError] = useState<string | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const files = attachments.filter(isFileAttachment)

  async function open(attachment: AttachmentMeta): Promise<void> {
    if (openingId !== null) {
      return
    }
    setOpenError(null)
    setOpeningId(attachment.id)
    const result = await window.api
      .openAttachment({ emailId, attachmentId: attachment.id })
      .catch(() => null)
    setOpeningId(null)
    if (!result?.ok) {
      setOpenError(openErrorMessage(attachment.filename, result))
    }
  }

  return (
    <section
      aria-label="Allegati"
      data-testid="attachments-section"
      className="mt-[22px] mb-[26px]"
    >
      <p className="mb-2.5 text-sm font-semibold text-on-surface-variant">Allegati</p>
      {files.length === 0 ? (
        <p data-testid="attachments-empty" className="text-[15px] text-on-surface-variant">
          Questa email non ha allegati
        </p>
      ) : (
        <>
          <div className="flex items-center gap-4 text-[15px]">
            <Switch
              id="include-attachments"
              checked={included}
              onCheckedChange={onIncludedChange}
            />
            <label htmlFor="include-attachments" className="cursor-pointer">
              Includi i file allegati all&apos;email ({files.length})
              <small className="block text-[13px] text-on-surface-variant">
                Vengono salvati, allegati all&apos;email o caricati su Drive insieme al documento.
              </small>
            </label>
          </div>
          {openError && (
            <Banner className="mt-3" data-testid="attachment-open-error">
              {openError}
            </Banner>
          )}
          <ul className="mt-3 flex max-h-[232px] flex-col gap-2 overflow-y-auto">
            {files.map((attachment) => {
              const image = attachedImages.find(({ id }) => id === attachment.id)
              return (
                <AttachmentRow
                  key={attachment.id}
                  attachment={attachment}
                  thumbnailSrc={image?.src ?? null}
                  dimmed={!included}
                  opening={openingId === attachment.id}
                  onOpen={() => void open(attachment)}
                  onPreview={() =>
                    image && setPreview({ name: attachment.filename, src: image.src })
                  }
                />
              )
            })}
          </ul>
        </>
      )}
      {preview && (
        <ImagePreviewDialog
          name={preview.name}
          src={preview.src}
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  )
}
