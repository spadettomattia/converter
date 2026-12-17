import { useDriveConnection } from '@renderer/apps/drive/hooks/use-drive-connection'
import { useMailbox } from '@renderer/apps/email/hooks/use-mailbox'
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

type LinkState = 'linked' | 'unlinked' | 'checking'

type LinkStatus = { readonly state: LinkState; readonly text: string }

const CHECKING: LinkStatus = { state: 'checking', text: 'Controllo in corso…' }

const STATE_ICONS: Readonly<Record<LinkState, string>> = {
  linked: 'check_circle',
  unlinked: 'link_off',
  checking: 'progress_activity'
}

function SectionTitle({ id, children }: { id: string; children: string }): React.JSX.Element {
  return (
    <h3 id={id} className="px-4 pt-3 pb-1 text-sm font-medium text-on-surface-variant">
      {children}
    </h3>
  )
}

function ThemeChoice({
  theme,
  onThemeChange
}: Pick<AccountMenuProps, 'theme' | 'onThemeChange'>): React.JSX.Element {
  return (
    <section aria-labelledby="account-theme-title" className="pb-4">
      <SectionTitle id="account-theme-title">Tema</SectionTitle>
      <div
        role="radiogroup"
        aria-labelledby="account-theme-title"
        data-testid="account-theme"
        className="mx-4 mt-1 flex overflow-hidden rounded-full border border-outline"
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
                'flex h-12 flex-1 cursor-pointer items-center justify-center gap-1.5 border-outline text-sm font-medium transition-colors not-first:border-l focus-visible:outline-none',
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

type LinkRowProps = {
  testId: string
  icon: string
  title: string
  status: LinkStatus
  onOpen: () => void
}

function LinkRow({ testId, icon, title, status, onOpen }: LinkRowProps): React.JSX.Element {
  return (
    <button
      type="button"
      data-testid={testId}
      data-state={status.state}
      onClick={onOpen}
      className="flex min-h-16 w-full cursor-pointer items-center gap-4 px-4 py-2 text-left transition-colors outline-none hover:bg-on-surface/8 focus-visible:bg-on-surface/12"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container">
        <Icon name={icon} size={22} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium">{title}</span>
        <span
          className={cn(
            'mt-0.5 flex min-w-0 items-center gap-1.5 text-sm',
            status.state === 'linked' ? 'text-primary' : 'text-on-surface-variant'
          )}
        >
          <Icon
            name={STATE_ICONS[status.state]}
            size={16}
            filled={status.state === 'linked'}
            className={cn('shrink-0', status.state === 'checking' && 'animate-spin')}
          />
          <span className="truncate">{status.text}</span>
        </span>
      </span>
      <Icon name="chevron_right" size={24} className="shrink-0 text-on-surface-variant" />
    </button>
  )
}

function mailboxStatus(mailbox: ReturnType<typeof useMailbox>): LinkStatus {
  if (!mailbox.status) {
    return CHECKING
  }
  return mailbox.status.connected
    ? { state: 'linked', text: mailbox.status.account.address }
    : { state: 'unlinked', text: 'Non collegata' }
}

function driveStatus(drive: ReturnType<typeof useDriveConnection>): LinkStatus {
  if (!drive.status) {
    return CHECKING
  }
  if (!drive.status.configured) {
    return { state: 'unlinked', text: "Non disponibile in questa versione dell'app" }
  }
  return drive.status.connected
    ? { state: 'linked', text: 'Collegato' }
    : { state: 'unlinked', text: 'Non collegato' }
}

function AccountDetails({ theme, onOpenApp, onThemeChange }: AccountMenuProps): React.JSX.Element {
  const mailbox = useMailbox(false)
  const drive = useDriveConnection()
  return (
    <div className="flex flex-col">
      <h2 className="px-4 pt-4 pb-1 text-lg font-semibold">Account</h2>
      <section aria-labelledby="account-links-title" className="pb-2">
        <SectionTitle id="account-links-title">Collegamenti</SectionTitle>
        <LinkRow
          testId="account-mailbox"
          icon="mail"
          title="Casella email"
          status={mailboxStatus(mailbox)}
          onOpen={() => onOpenApp('email')}
        />
        <LinkRow
          testId="account-drive"
          icon="add_to_drive"
          title="Google Drive"
          status={driveStatus(drive)}
          onOpen={() => onOpenApp('drive')}
        />
      </section>
      <hr className="mx-4 border-outline-variant" />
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
      <PopoverContent side="right" align="end" sideOffset={8} className="w-[360px] p-0">
        <AccountDetails {...props} />
      </PopoverContent>
    </Popover>
  )
}
