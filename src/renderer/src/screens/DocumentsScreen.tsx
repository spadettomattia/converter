import { useState, type Dispatch } from 'react'

import { DriveDocumentRow } from '@renderer/components/drive/DriveDocumentRow'
import type { ChosenFolder } from '@renderer/components/drive/DriveFolderDialog'
import { ShareWizard } from '@renderer/components/drive/ShareWizard'
import { ScreenFooter } from '@renderer/components/ScreenFooter'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import {
  MAX_DOCUMENTS,
  useDriveDocuments,
  type DocumentsError
} from '@renderer/hooks/use-drive-documents'
import type { AppAction, AppState } from '@renderer/state/app-state'

type DocumentsScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

const ERROR_MESSAGES: Readonly<Record<DocumentsError, string>> = {
  'auth-required': 'Collega di nuovo Google Drive per vedere se i documenti sono ancora lì.',
  failed: 'Non riesco a leggere lo stato dei documenti da Google Drive.'
}

function EmptyState(): React.JSX.Element {
  return (
    <div
      data-testid="documents-empty"
      className="flex flex-col items-center gap-3 py-16 text-center text-on-surface-variant"
    >
      <Icon name="cloud_upload" size={48} />
      <p className="text-lg">Non hai ancora caricato documenti su Google Drive.</p>
    </div>
  )
}

export function DocumentsScreen({ dispatch }: DocumentsScreenProps): React.JSX.Element {
  const { documents, total, loading, error, reload } = useDriveDocuments()
  const [sharing, setSharing] = useState<ChosenFolder | null>(null)

  async function reconnect(): Promise<void> {
    const result = await window.api.connectDrive().catch(() => null)
    if (result?.ok) {
      reload()
    }
  }

  if (sharing) {
    return (
      <ShareWizard
        folder={sharing}
        onBack={() => setSharing(null)}
        onFinish={() => {
          setSharing(null)
          reload()
        }}
      />
    )
  }

  return (
    <>
      <main className="flex min-h-0 flex-1 flex-col px-7 pt-1">
        <h2 className="text-[30px] leading-tight font-semibold tracking-tight text-balance">
          I miei documenti su Google Drive
        </h2>
        <p className="mt-1.5 text-base text-on-surface-variant">
          Qui trovi i documenti che hai caricato con Converti e cosa è successo dopo.
        </p>
        {error && (
          <Banner
            className="mt-4"
            data-testid="documents-error"
            actionLabel={error === 'auth-required' ? 'Collega' : 'Riprova'}
            onAction={error === 'auth-required' ? () => void reconnect() : reload}
          >
            {ERROR_MESSAGES[error]}
          </Banner>
        )}
        <div className="mt-4 mb-4 min-h-0 flex-1 overflow-y-auto rounded-lg bg-surface-container-low p-2">
          {loading && documents.length === 0 && (
            <div
              role="status"
              aria-label="Caricamento in corso"
              className="flex min-h-[200px] items-center justify-center text-primary"
            >
              <Icon name="progress_activity" size={44} className="animate-spin" />
            </div>
          )}
          {!loading && documents.length === 0 && !error && <EmptyState />}
          {documents.length > 0 && (
            <ul data-testid="documents-list">
              {documents.map((document) => (
                <DriveDocumentRow
                  key={document.entry.fileId}
                  document={document}
                  onOpen={() => void window.api.openDriveFile({ fileId: document.entry.fileId })}
                  onShare={() =>
                    setSharing({ id: document.entry.folderId, name: document.entry.folderName })
                  }
                />
              ))}
            </ul>
          )}
          {total > MAX_DOCUMENTS && (
            <p data-testid="documents-limit" className="px-4 py-3 text-sm text-on-surface-variant">
              {`Ti mostro gli ultimi ${MAX_DOCUMENTS} documenti che hai caricato.`}
            </p>
          )}
        </div>
      </main>
      <ScreenFooter
        start={
          <Button
            variant="text"
            size="lg"
            data-testid="documents-back"
            onClick={() => dispatch({ type: 'step-set', step: 'choose' })}
          >
            <Icon name="arrow_back" size={20} />
            Indietro
          </Button>
        }
      >
        <Button variant="outlined" size="lg" disabled={loading} onClick={reload}>
          <Icon name="refresh" size={20} />
          Aggiorna
        </Button>
      </ScreenFooter>
    </>
  )
}
