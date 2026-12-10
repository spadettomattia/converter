import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import type { DriveContactsControl } from '@renderer/hooks/use-drive-contacts'

type ShareContactsPromptProps = {
  contacts: DriveContactsControl
}

export function ShareContactsPrompt({
  contacts
}: ShareContactsPromptProps): React.JSX.Element | null {
  const { googleContacts, connecting, connectMessage, connect } = contacts
  if (googleContacts === 'error') {
    return (
      <p data-testid="share-contacts-error" role="status" className="px-4 text-xs text-error">
        Non riesco a leggere i contatti Google.
      </p>
    )
  }
  if (googleContacts !== 'not-granted') {
    return null
  }
  return (
    <div
      data-testid="share-contacts-prompt"
      className="flex flex-wrap items-center gap-x-2 px-4 text-xs text-on-surface-variant"
    >
      <span>Vuoi i suggerimenti dai tuoi contatti Google?</span>
      {connecting ? (
        <span role="status" className="inline-flex items-center gap-1 text-primary">
          <Icon name="progress_activity" size={16} className="animate-spin" />
          Attendo la conferma nel browser…
        </span>
      ) : (
        <Button
          variant="text"
          size="sm"
          className="h-6 px-2 text-xs"
          data-testid="share-contacts-connect"
          onClick={() => void connect()}
        >
          Collega i contatti
        </Button>
      )}
      {connectMessage && (
        <span role="alert" className="basis-full text-error">
          {connectMessage}
        </span>
      )}
    </div>
  )
}
