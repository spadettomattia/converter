import { Icon } from '@renderer/components/ui/icon'
import { cn } from '@renderer/lib/utils'
import type { ViewId } from '@renderer/state/app-state'

type AppHeaderProps = {
  view: ViewId
  onNavigate: (view: ViewId) => void
}

type Section = {
  readonly id: ViewId
  readonly icon: string
  readonly label: string
  readonly description: string
}

const SECTIONS: ReadonlyArray<Section> = [
  { id: 'email', icon: 'mail', label: 'Email', description: 'Converti e carica le email' },
  {
    id: 'drive',
    icon: 'add_to_drive',
    label: 'Google Drive',
    description: 'Cartelle, file e condivisioni'
  }
]

const NO_DRAG = '[-webkit-app-region:no-drag]'

function SectionTab({
  section,
  active,
  onNavigate
}: {
  section: Section
  active: boolean
  onNavigate: (view: ViewId) => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      data-testid={`nav-${section.id}`}
      aria-current={active ? 'page' : undefined}
      onClick={() => onNavigate(section.id)}
      className={cn(
        'state-layer flex min-w-0 cursor-pointer items-center gap-3 rounded-xl border px-4 py-2.5 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40',
        active
          ? 'border-primary bg-secondary-container text-on-secondary-container'
          : 'border-outline-variant bg-surface-container-low text-on-surface'
      )}
    >
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-[10px]',
          active
            ? 'bg-primary text-on-primary'
            : 'bg-surface-container-high text-on-surface-variant'
        )}
      >
        <Icon name={section.icon} size={22} filled={active} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[15px] leading-5 font-semibold">{section.label}</span>
        <span
          className={cn(
            'block truncate text-[13px] leading-5',
            active ? 'text-on-secondary-container/80' : 'text-on-surface-variant'
          )}
        >
          {section.description}
        </span>
      </span>
    </button>
  )
}

export function AppHeader({ view, onNavigate }: AppHeaderProps): React.JSX.Element {
  return (
    <header className="shrink-0 bg-surface select-none">
      <div className="flex h-12 items-center pr-[calc(100vw_-_env(titlebar-area-width,100vw)_+_var(--spacing)*7)] pl-7 [-webkit-app-region:drag]">
        <button
          type="button"
          data-testid="nav-home"
          aria-label="Torna all'inizio"
          className={cn(
            'flex cursor-pointer items-center gap-2.5 rounded-md outline-none',
            NO_DRAG
          )}
          onClick={() => onNavigate('home')}
        >
          <span className="flex size-8 items-center justify-center rounded-[9px] bg-primary text-on-primary">
            <Icon name="mail" size={20} filled />
          </span>
          <h1 className="text-base leading-6 font-semibold">Converti</h1>
        </button>
      </div>
      {view !== 'home' && (
        <nav aria-label="Sezioni" className="grid grid-cols-2 gap-3 px-7 pt-1 pb-4">
          {SECTIONS.map((section) => (
            <SectionTab
              key={section.id}
              section={section}
              active={section.id === view}
              onNavigate={onNavigate}
            />
          ))}
        </nav>
      )}
    </header>
  )
}
