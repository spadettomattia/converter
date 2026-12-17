import { useDriveConnection } from '@renderer/apps/drive/hooks/use-drive-connection'
import { useMailbox } from '@renderer/apps/email/hooks/use-mailbox'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { Popover, PopoverContent, PopoverTrigger } from '@renderer/components/ui/popover'
import { cn } from '@renderer/lib/utils'
import type { AppId } from '@renderer/shell/history'
import type { ThemeMode } from '@shared/theme'
import { RailItem } from '@renderer/shell/RailItem'

type AccountMenuProps = {
  theme: ThemeMode
  onOpenApp: (app: AppId) => void
  onThemeChange: (theme: ThemeMode) => void
}

const THEME_OPTIONS: ReadonlyArray<{ mode: ThemeMode; icon: string; label: string }> = [
  { mode: 'system', icon: 'computer', label: 'Sistema' },
  { mode: 'light', icon: 'light_mode', label: 'Chiaro' },
  { mode: 'dark', icon: 'dark_mode', label: 'Scuro' }
]

function ThemeChoice({
  theme,
  onThemeChange
}: Pick<AccountMenuProps, 'theme' | 'onThemeChange'>): React.JSX.Element {
  return (
    <section aria-labelledby="account-theme-title" className="flex flex-col gap-2 pt-3">
      <h2 id="account-theme-title" className="text-base font-semibold">
        Tema
      </h2>
      <div
        role="radiogroup"
        aria-labelledby="account-theme-title"
        data-testid="account-theme"
        className="flex overflow-hidden rounded-full border border-outline"
      >
        {THEME_OPTIONS.map(({ mode, icon, label }) => {
          const selected = mode === theme
          return (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={selected}
              data-testid={`theme-${mode}`}
              onClick={() => onThemeChange(mode)}
              className={cn(
                'flex h-12 flex-1 items-center justify-center gap-1.5 border-outline text-sm font-medium transition-colors not-first:border-l focus-visible:outline-none',
                selected
                  ? 'bg-secondary-container text-on-secondary-container'
                  : 'text-on-surface hover:bg-on-surface/8 focus-visible:bg-on-surface/12'
              )}
            >
              <Icon name={selected ? 'check' : icon} size={18} />
              {label}
            </button>
          )
        })}
      </div>
    </section>
  )
}

type AccountRowProps = {
  testId: string
  icon: string
  title: string
  status: string
  action: string
  onAction: () => void
}

function AccountRow({
  testId,
  icon,
  title,
  status,
  action,
  onAction
}: AccountRowProps): React.JSX.Element {
  return (
    <section data-testid={testId} aria-label={title} className="flex items-start gap-3 py-2">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container">
        <Icon name={icon} size={22} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <h3 className="text-[15px] font-semibold">{title}</h3>
          <p className="truncate text-sm text-on-surface-variant">{status}</p>
        </div>
        <Button variant="tonal" size="md" className="self-start" onClick={onAction}>
          {action}
        </Button>
      </div>
    </section>
  )
}

function mailboxStatus(mailbox: ReturnType<typeof useMailbox>): string {
  if (!mailbox.status) {
    return 'Controllo in corso…'
  }
  return mailbox.status.connected ? mailbox.status.account.address : 'Non collegata'
}

function driveStatus(drive: ReturnType<typeof useDriveConnection>): string {
  if (!drive.status) {
    return 'Controllo in corso…'
  }
  if (!drive.status.configured) {
    return "Non disponibile in questa versione dell'app"
  }
  return drive.status.connected ? 'Collegato' : 'Non collegato'
}

function AccountDetails({ theme, onOpenApp, onThemeChange }: AccountMenuProps): React.JSX.Element {
  const mailbox = useMailbox(false)
  const drive = useDriveConnection()
  return (
    <div className="flex flex-col">
      <h2 className="pb-1 text-base font-semibold">Collegamenti</h2>
      <AccountRow
        testId="account-mailbox"
        icon="mail"
        title="Casella email"
        status={mailboxStatus(mailbox)}
        action="Apri Email"
        onAction={() => onOpenApp('email')}
      />
      <AccountRow
        testId="account-drive"
        icon="add_to_drive"
        title="Google Drive"
        status={driveStatus(drive)}
        action="Apri Drive"
        onAction={() => onOpenApp('drive')}
      />
      <ThemeChoice theme={theme} onThemeChange={onThemeChange} />
    </div>
  )
}

export function AccountMenu(props: AccountMenuProps): React.JSX.Element {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <RailItem icon="account_circle" label="Account" data-testid="open-account" />
      </PopoverTrigger>
      <PopoverContent side="right" align="end" sideOffset={8} className="w-80">
        <AccountDetails {...props} />
      </PopoverContent>
    </Popover>
  )
}
