import { useState } from 'react'

import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { SUITE_NAME } from '@renderer/shell/brand'

type UpdateBannerProps = {
  readonly version: string
  readonly delivery?: 'download'
  readonly onDismiss: () => void
}

export function UpdateBanner({
  version,
  delivery,
  onDismiss
}: UpdateBannerProps): React.JSX.Element {
  const [pending, setPending] = useState(false)
  const manual = delivery === 'download'

  const install = async (): Promise<void> => {
    if (pending) {
      return
    }
    setPending(true)
    try {
      await window.api.installUpdate()
      if (manual) {
        setPending(false)
      }
    } catch {
      setPending(false)
    }
  }

  return (
    <Banner variant="info" icon="system_update" data-testid="update-banner" className="mx-6 mt-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {manual ? 'È disponibile' : 'È pronta'} una nuova versione di {SUITE_NAME} ({version}).
          </p>
          <p>
            {manual
              ? "Scaricala e sostituisci l'app nella cartella Applicazioni."
              : "Puoi continuare: si installerà quando chiudi l'app."}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="text"
            size="sm"
            className="text-current"
            data-testid="update-dismiss"
            onClick={onDismiss}
          >
            Più tardi
          </Button>
          <Button
            size="sm"
            data-testid="update-install"
            disabled={pending}
            onClick={() => void install()}
          >
            {manual ? 'Scarica' : pending ? 'Riavvio…' : 'Riavvia e aggiorna'}
          </Button>
        </div>
      </div>
    </Banner>
  )
}
