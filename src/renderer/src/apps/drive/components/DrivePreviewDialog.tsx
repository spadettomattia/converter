import { useState } from 'react'

import type { DriveFileItem } from '@shared/ipc'

import { EmailBody } from '@renderer/apps/email/components/EmailBody'
import { PdfSourcePages } from '@renderer/apps/templates/components/fill/PdfSourcePages'
import { useDriveDocument } from '@renderer/apps/templates/hooks/use-drive-document'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import {
  DocumentFrame,
  DocumentFrameBody,
  DocumentFrameTitle
} from '@renderer/components/ui/document-frame'
import { Icon } from '@renderer/components/ui/icon'
import { previewMessage } from '@renderer/lib/drive-messages'
import { sourceSubtitle } from '@renderer/lib/drive-source'

type DrivePreviewDialogProps = {
  file: DriveFileItem
  canFill: boolean
  onFill: (file: DriveFileItem) => void
  onClose: () => void
}

function openInDrive(fileId: string): void {
  void window.api.openDriveFile({ fileId }).catch(() => undefined)
}

const ignoreRoot = (): undefined => undefined

export function DrivePreviewDialog({
  file,
  canFill,
  onFill,
  onClose
}: DrivePreviewDialogProps): React.JSX.Element {
  const [attempt, setAttempt] = useState(0)
  const load = useDriveDocument(file.id, attempt)

  return (
    <DocumentFrame
      testId="drive-preview"
      printTitle={file.name}
      onClose={onClose}
      actions={
        <>
          <Button
            variant="tonal"
            data-testid="preview-open-in-drive"
            onClick={() => openInDrive(file.id)}
          >
            <Icon name="open_in_new" size={20} />
            Apri in Drive
          </Button>
          {canFill && load.status === 'ready' && (
            <Button data-testid="preview-fill" onClick={() => onFill(file)}>
              <Icon name="assignment" size={20} />
              Compila modulo
            </Button>
          )}
        </>
      }
    >
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-8">
        <DocumentFrameBody>
          <DocumentFrameTitle className="text-[22px] leading-snug font-normal text-balance">
            {file.name}
          </DocumentFrameTitle>
          {load.status === 'ready' && (
            <p className="mt-1 text-sm text-on-surface-variant">{sourceSubtitle(load.document)}</p>
          )}
          <div className="mt-4">
            {load.status === 'loading' && (
              <p role="status" className="py-10 text-center text-on-surface-variant">
                Sto aprendo il documento…
              </p>
            )}
            {load.status === 'failed' && (
              <Banner
                data-testid="preview-error"
                actionLabel={load.reason === 'unsupported' ? undefined : 'Riprova'}
                onAction={() => setAttempt((value) => value + 1)}
              >
                {previewMessage(load.reason)}
              </Banner>
            )}
            {load.status === 'ready' &&
              (load.body.kind === 'html' ? (
                <EmailBody document={load.body.document} testId="drive-preview-body" />
              ) : (
                <PdfSourcePages pdf={load.body.pdf} onRoot={ignoreRoot} />
              ))}
          </div>
        </DocumentFrameBody>
      </div>
    </DocumentFrame>
  )
}
