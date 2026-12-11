import { useState } from 'react'

import { GuideDialog } from '@renderer/components/guide/GuideDialog'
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
}

const SECTIONS: ReadonlyArray<Section> = [
  { id: 'email', icon: 'mail', label: 'Email' },
  { id: 'drive', icon: 'add_to_drive', label: 'Google Drive' },
  { id: 'templates', icon: 'assignment', label: 'Modelli' }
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
        'group flex h-20 min-w-[90px] cursor-pointer px-4 flex-col items-center justify-center gap-1 outline-none',
        active ? 'text-on-surface' : 'text-on-surface-variant'
      )}
    >
      <span
        data-testid={active ? 'nav-indicator' : undefined}
        className={cn(
          'flex h-8 w-14 items-center justify-center rounded-full transition-colors group-focus-visible:ring-[3px] group-focus-visible:ring-ring/40',
          active
            ? 'bg-secondary-container text-on-secondary-container'
            : 'group-hover:bg-on-surface/8 group-active:bg-on-surface/12'
        )}
      >
        <Icon name={section.icon} size={24} filled={active} />
      </span>
      <span className={cn('truncate text-sm leading-5', active ? 'font-semibold' : 'font-medium')}>
        {section.label}
      </span>
    </button>
  )
}

export function AppHeader({ view, onNavigate }: AppHeaderProps): React.JSX.Element {
  const [guideOpen, setGuideOpen] = useState(false)
  return (
    <header className="shrink-0 border-b border-outline-variant bg-surface-container select-none">
      <div className="flex h-8 items-center pr-[calc(100vw_-_env(titlebar-area-width,100vw)_+_var(--spacing)*3)] pl-3 [-webkit-app-region:drag]">
        <button
          type="button"
          data-testid="nav-home"
          aria-label="Torna all'inizio"
          className={cn('flex cursor-pointer items-center rounded-md outline-none', NO_DRAG)}
          onClick={() => onNavigate('home')}
        >
          <h1 className="text-sm leading-5 font-semibold">Converti</h1>
        </button>
        <button
          type="button"
          data-testid="open-guide"
          onClick={() => setGuideOpen(true)}
          className={cn(
            'state-layer ml-auto flex h-7 cursor-pointer items-center gap-1.5 rounded-full pr-3 pl-2 text-[13px] font-medium text-on-surface-variant outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40',
            NO_DRAG
          )}
        >
          <Icon name="help" size={18} />
          Vai alla guida
        </button>
      </div>
      {view !== 'home' && (
        <nav aria-label="Sezioni" className="flex px-3">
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
      <GuideDialog open={guideOpen} onClose={() => setGuideOpen(false)} />
    </header>
  )
}
