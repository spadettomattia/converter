import { useState } from 'react'

import { GuideDialog } from '@renderer/components/guide/GuideDialog'
import { AccountMenu } from '@renderer/shell/AccountMenu'
import { APPS } from '@renderer/shell/apps'
import type { AppId } from '@renderer/shell/history'
import { RailItem } from '@renderer/shell/RailItem'

type NavigationRailProps = {
  active: AppId
  onOpenApp: (app: AppId) => void
}

export function NavigationRail({ active, onOpenApp }: NavigationRailProps): React.JSX.Element {
  const [guideOpen, setGuideOpen] = useState(false)
  return (
    <nav
      aria-label="Strumenti"
      className="flex w-[88px] shrink-0 flex-col items-center gap-3 bg-surface-container py-3 select-none"
    >
      {APPS.map((app) => (
        <RailItem
          key={app.id}
          data-testid={`nav-${app.id}`}
          icon={app.icon}
          label={app.label}
          active={app.id === active}
          onClick={() => onOpenApp(app.id)}
        />
      ))}
      <div className="flex-1" />
      <RailItem
        icon="help"
        label="Guida"
        data-testid="open-guide"
        onClick={() => setGuideOpen(true)}
      />
      <AccountMenu onOpenApp={onOpenApp} />
      <GuideDialog open={guideOpen} onClose={() => setGuideOpen(false)} />
    </nav>
  )
}
