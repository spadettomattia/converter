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
        'state-layer flex h-16 min-w-[90px] cursor-pointer justify-center px-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40',
        active ? 'text-primary' : 'text-on-surface-variant'
      )}
    >
      <span className="relative flex flex-col items-center justify-center gap-0.5">
        <Icon name={section.icon} size={24} filled={active} />
        <span className="text-sm leading-5 font-medium">{section.label}</span>
        {active && (
          <span
            data-testid="nav-indicator"
            className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-[3px] bg-primary"
          />
        )}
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
