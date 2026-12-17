import { useState, type Dispatch } from 'react'

import { ConnectMailboxDialog } from '@renderer/apps/email/components/mailbox/ConnectMailboxDialog'
import { MailboxConnectCta } from '@renderer/apps/email/components/mailbox/MailboxConnectCta'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { useDriveConnection } from '@renderer/apps/drive/hooks/use-drive-connection'
import { useEmlFolder } from '@renderer/apps/email/hooks/use-eml-folder'
import { useTemplates } from '@renderer/apps/templates/hooks/use-templates'
import { useMailbox } from '@renderer/apps/email/hooks/use-mailbox'
import { chooseEmail, openApp } from '@renderer/intents/intents'
import { isRecent } from '@renderer/lib/format'
import { cn } from '@renderer/lib/utils'
import { TopAppBar } from '@renderer/shell/TopAppBar'
import type { AppAction } from '@renderer/state/app-state'

import { RecentActivity } from './RecentActivity'
import { useActivity } from './use-activity'

type HomeScreenProps = {
  dispatch: Dispatch<AppAction>
}

type ChoiceCardProps = {
  testId: string
  icon: string
  tone: string
  title: string
  text: string
  note: string | null
  action: string
  primary: boolean
  disabled?: boolean
  onClick: () => void
}

function ChoiceCard({
  testId,
  icon,
  tone,
  title,
  text,
  note,
  action,
  primary,
  disabled = false,
  onClick
}: ChoiceCardProps): React.JSX.Element {
  return (
    <section
      aria-label={title}
      data-testid={testId}
      className="flex flex-col gap-3.5 rounded-[28px] bg-surface-container-low p-7"
    >
      <span className={cn('flex size-[72px] items-center justify-center rounded-[22px]', tone)}>
        <Icon name={icon} size={40} filled />
      </span>
      <h2 className="text-[22px] font-semibold">{title}</h2>
      <p className="flex-1 text-[15px] leading-relaxed text-on-surface-variant">{text}</p>
      {note && <p className="text-[13px] text-on-surface-variant">{note}</p>}
      <Button
        variant={primary ? 'filled' : 'tonal'}
        size="xl"
        disabled={disabled}
        data-testid={`${testId}-go`}
        onClick={onClick}
      >
        {action}
        <Icon name="arrow_forward" size={22} />
      </Button>
    </section>
  )
}

function emailNote(mailboxAddress: string | null, count: number): string | null {
  if (mailboxAddress) {
    return `Dalla casella ${mailboxAddress}`
  }
  if (count === 0) {
    return null
  }
  return count === 1 ? '1 email nuova nella cartella' : `${count} email nuove nella cartella`
}

function templatesNote(count: number): string | null {
  if (count === 0) {
    return null
  }
  return count === 1 ? '1 modello pronto' : `${count} modelli pronti`
}

export function HomeScreen({ dispatch }: HomeScreenProps): React.JSX.Element {
  const folder = useEmlFolder()
  const { templates } = useTemplates()
  const drive = useDriveConnection()
  const recent = (folder.listing?.entries ?? []).filter((entry) => isRecent(entry.modifiedAt))
  const driveMissing = drive.status?.configured === false
  const mailbox = useMailbox(false)
  const [connecting, setConnecting] = useState(false)
  const mailboxAddress = mailbox.status?.connected ? mailbox.status.account.address : null
  const openEmail = (): void => dispatch(chooseEmail())
  const activity = useActivity()

  return (
    <>
      <TopAppBar title="Riepilogo" />
      <main className="flex min-h-0 flex-1 flex-col items-center gap-7 overflow-y-auto px-7 pt-6 pb-10">
        <div className="text-center">
          <h2 className="text-[30px] font-semibold">Cosa vuoi fare?</h2>
          <p className="mt-1.5 text-base text-on-surface-variant">
            Puoi sempre passare dall&apos;una all&apos;altra con i pulsanti a sinistra.
          </p>
        </div>
        {mailbox.status?.connected === false && (
          <div className="w-full max-w-[1180px]">
            <MailboxConnectCta testId="home-mailbox" large onConnect={() => setConnecting(true)} />
          </div>
        )}
        <div className="grid w-full max-w-[1180px] grid-cols-3 gap-5">
          <ChoiceCard
            testId="home-email"
            icon="mail"
            tone="bg-primary-container text-on-primary-container"
            title="Mettere un'email su Drive"
            text="Scegli un'email: la trasformo in documento e la metto nella cartella che vuoi."
            note={emailNote(mailboxAddress, recent.length)}
            action="Scegli l'email"
            primary
            onClick={openEmail}
          />
          <ChoiceCard
            testId="home-drive"
            icon="add_to_drive"
            tone="bg-secondary-container text-on-secondary-container"
            title="Guardare i documenti su Drive"
            text="Apri le tue cartelle, creane di nuove e decidi chi può vederle."
            note={
              driveMissing ? "Google Drive non è disponibile in questa versione dell'app." : null
            }
            action="Apri Google Drive"
            primary={false}
            disabled={driveMissing}
            onClick={() => dispatch(openApp('drive'))}
          />
          <ChoiceCard
            testId="home-templates"
            icon="assignment"
            tone="bg-tertiary-container text-on-tertiary-container"
            title="Preparare i modelli"
            text="Carica un modulo PDF, come l'Ordine di Servizio, e indica dove scrivere i dati."
            note={templatesNote(templates?.length ?? 0)}
            action="Apri i modelli"
            primary={false}
            onClick={() => dispatch(openApp('templates'))}
          />
        </div>
        <RecentActivity
          entries={activity.entries}
          failed={activity.failed}
          now={new Date()}
          onOpen={(app) => (app === 'email' ? openEmail() : dispatch(openApp(app)))}
        />
        {connecting && (
          <ConnectMailboxDialog
            initialAccount={null}
            connect={mailbox.connect}
            onClose={() => setConnecting(false)}
            onConnected={openEmail}
          />
        )}
      </main>
    </>
  )
}
