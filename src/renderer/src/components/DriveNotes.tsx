import { DriveFolderRow } from '@renderer/components/DriveFolderRow'
import { Button } from '@renderer/components/ui/button'
import type { ActionKind } from '@renderer/hooks/use-document-actions'
import type { DriveConnection } from '@renderer/hooks/use-drive-connection'

type DriveNotesProps = {
  drive: DriveConnection
  pending: ActionKind | null
  onPick: () => void
}

const LINK_BUTTON_CLASS = 'h-auto p-0 text-xs'
const BROWSER_LOGIN_MESSAGE = "Completa l'accesso a Google nel browser…"
const BROWSER_PICK_MESSAGE = 'Completa la scelta nel browser…'

type WaitingProps = { message: string; onCancel: () => void }

function WaitingForBrowser({ message, onCancel }: WaitingProps): React.JSX.Element {
  return (
    <div className="flex flex-col items-start gap-1" data-testid="drive-waiting">
      <p className="text-xs text-muted-foreground">{message}</p>
      <Button
        variant="link"
        className={LINK_BUTTON_CLASS}
        onClick={onCancel}
        data-testid="drive-cancel"
      >
        Annulla
      </Button>
    </div>
  )
}

export function DriveNotes({ drive, pending, onPick }: DriveNotesProps): React.JSX.Element | null {
  const { status } = drive
  if (!status) {
    return null
  }
  if (!status.configured) {
    return (
      <p className="text-xs text-muted-foreground" data-testid="drive-not-configured">
        Google Drive non configurato
      </p>
    )
  }
  const needsBrowser =
    pending === 'pick' || (pending === 'drive' && (!status.connected || status.folderName === null))
  if (needsBrowser) {
    const message =
      pending === 'drive' && !status.connected ? BROWSER_LOGIN_MESSAGE : BROWSER_PICK_MESSAGE
    return <WaitingForBrowser message={message} onCancel={() => void drive.cancelAuth()} />
  }
  if (!status.connected) {
    return null
  }
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span data-testid="drive-connected">Google Drive collegato</span>
        <Button
          variant="link"
          className={LINK_BUTTON_CLASS}
          disabled={pending !== null}
          onClick={() => void drive.disconnect()}
          data-testid="drive-disconnect"
        >
          Scollega
        </Button>
      </div>
      <DriveFolderRow folderName={status.folderName} disabled={pending !== null} onPick={onPick} />
    </div>
  )
}
