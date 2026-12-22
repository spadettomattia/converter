import { useEffect, useState } from 'react'

import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { CircularProgress } from '@renderer/components/ui/circular-progress'
import { SUITE_NAME } from '@renderer/shell/brand'

type UpdateBannerProps = {
  readonly version: string
  readonly delivery?: 'download'
  readonly onDismiss: () => void
}

type FrameProps = {
  readonly title: string
  readonly detail: string
  readonly action: React.ReactNode
  readonly onDismiss: () => void
}

function BannerFrame({ title, detail, action, onDismiss }: FrameProps): React.JSX.Element {
  return (
    <Banner variant="info" icon="system_update" data-testid="update-banner" className="mx-6 mt-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="font-medium">{title}</p>
          <p>{detail}</p>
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
          {action}
        </div>
      </div>
    </Banner>
  )
}

type DownloadStep = 'available' | 'in-progress' | 'downloaded' | 'failed' | 'open-failed'

const STEP_DETAILS: Readonly<Record<DownloadStep, string>> = {
  available: 'Scaricala da qui: puoi continuare a lavorare.',
  'in-progress': 'La sto scaricando: puoi continuare a lavorare.',
  downloaded: `Premi Installa: ${SUITE_NAME} si chiude e si apre una finestra. Trascina ${SUITE_NAME} in Applicazioni, scegli Sostituisci e riaprila.`,
  failed: 'Non sono riuscito a scaricarla. Riprova, oppure scaricala dal sito.',
  'open-failed': 'Non sono riuscito ad aprirla. Riprova.'
}

function DownloadBanner({
  version,
  onDismiss
}: Omit<UpdateBannerProps, 'delivery'>): React.JSX.Element {
  const [step, setStep] = useState<DownloadStep>('available')
  const [progress, setProgress] = useState(0)

  useEffect(() => window.api.onUpdateProgress(setProgress), [])

  const download = async (): Promise<void> => {
    setProgress(0)
    setStep('in-progress')
    const result = await window.api.downloadUpdate().catch(() => ({ ok: false }))
    setStep(result.ok ? 'downloaded' : 'failed')
  }

  const install = (): void => {
    window.api.installUpdate().catch(() => setStep('open-failed'))
  }

  const openPage = (): void => {
    void window.api.installUpdate().catch(() => undefined)
  }

  return (
    <BannerFrame
      title={`È disponibile una nuova versione di ${SUITE_NAME} (${version}).`}
      detail={STEP_DETAILS[step]}
      onDismiss={onDismiss}
      action={
        <>
          {step === 'in-progress' && (
            <CircularProgress value={progress} label="Scaricamento dell'aggiornamento" />
          )}
          {step === 'failed' && (
            <Button
              variant="text"
              size="sm"
              className="text-current"
              data-testid="update-open-page"
              onClick={openPage}
            >
              Apri il sito
            </Button>
          )}
          {(step === 'available' || step === 'failed') && (
            <Button size="sm" data-testid="update-download" onClick={() => void download()}>
              {step === 'failed' ? 'Riprova' : 'Scarica'}
            </Button>
          )}
          {(step === 'downloaded' || step === 'open-failed') && (
            <Button size="sm" data-testid="update-install" onClick={install}>
              {step === 'open-failed' ? 'Riprova' : 'Installa'}
            </Button>
          )}
        </>
      }
    />
  )
}

function RestartBanner({
  version,
  onDismiss
}: Omit<UpdateBannerProps, 'delivery'>): React.JSX.Element {
  const [pending, setPending] = useState(false)

  const install = async (): Promise<void> => {
    if (pending) {
      return
    }
    setPending(true)
    try {
      await window.api.installUpdate()
    } catch {
      setPending(false)
    }
  }

  return (
    <BannerFrame
      title={`È pronta una nuova versione di ${SUITE_NAME} (${version}).`}
      detail="Puoi continuare: si installerà quando chiudi l'app."
      onDismiss={onDismiss}
      action={
        <Button
          size="sm"
          data-testid="update-install"
          disabled={pending}
          onClick={() => void install()}
        >
          {pending ? 'Riavvio…' : 'Riavvia e aggiorna'}
        </Button>
      }
    />
  )
}

export function UpdateBanner({ delivery, ...props }: UpdateBannerProps): React.JSX.Element {
  return delivery === 'download' ? <DownloadBanner {...props} /> : <RestartBanner {...props} />
}
