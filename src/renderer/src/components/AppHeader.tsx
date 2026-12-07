import { Icon } from '@renderer/components/ui/icon'
import { cn } from '@renderer/lib/utils'
import type { ViewId } from '@renderer/state/app-state'

type AppHeaderProps = {
  view: ViewId
  onNavigate: (view: ViewId) => void
}

const SECTIONS: ReadonlyArray<{
  readonly id: ViewId
  readonly icon: string
  readonly label: string
}> = [
  { id: 'email', icon: 'mail', label: 'Email' },
  { id: 'drive', icon: 'add_to_drive', label: 'Google Drive' }
]

const NO_DRAG = '[-webkit-app-region:no-drag]'

export function AppHeader({ view, onNavigate }: AppHeaderProps): React.JSX.Element {
  return (
    <header className="flex h-16 shrink-0 items-center gap-6 bg-surface pr-[calc(100vw_-_env(titlebar-area-width,100vw)_+_var(--spacing)*7)] pl-7 select-none [-webkit-app-region:drag]">
      <button
        type="button"
        data-testid="nav-home"
        aria-label="Torna all'inizio"
        className={cn('flex cursor-pointer items-center gap-2.5 rounded-md outline-none', NO_DRAG)}
        onClick={() => onNavigate('home')}
      >
        <span className="flex size-9 items-center justify-center rounded-[10px] bg-primary text-on-primary">
          <Icon name="mail" size={22} filled />
        </span>
        <h1 className="text-lg font-semibold">Converti</h1>
      </button>
      {view !== 'home' && (
        <nav
          aria-label="Sezioni"
          className={cn('flex gap-1 rounded-full bg-surface-container p-1', NO_DRAG)}
        >
          {SECTIONS.map((section) => {
            const active = section.id === view
            return (
              <button
                key={section.id}
                type="button"
                data-testid={`nav-${section.id}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(section.id)}
                className={cn(
                  'state-layer flex h-10 cursor-pointer items-center gap-2 rounded-full px-[18px] text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40',
                  active
                    ? 'bg-secondary-container font-semibold text-on-secondary-container'
                    : 'text-on-surface-variant'
                )}
              >
                <Icon name={section.icon} size={20} filled={active} />
                {section.label}
              </button>
            )
          })}
        </nav>
      )}
    </header>
  )
}
