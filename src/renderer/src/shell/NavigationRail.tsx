import { useState } from 'react'

import logo from '@renderer/assets/logo.svg'
import { GuideDialog } from '@renderer/components/guide/GuideDialog'
import { AccountMenu } from '@renderer/shell/AccountMenu'
import { APPS } from '@renderer/shell/apps'
import type { AppId } from '@renderer/shell/history'
import { cn } from '@renderer/lib/utils'
import { isMacPlatform } from '@renderer/lib/shortcuts'
import { RailItem } from '@renderer/shell/RailItem'
import type { ThemeMode } from '@shared/theme'

type NavigationRailProps = {
  active: AppId
  pending: ReadonlyArray<AppId>
  theme: ThemeMode
  onOpenApp: (app: AppId) => void
  onThemeChange: (theme: ThemeMode) => void
}

export function NavigationRail({
  active,
  pending,
  theme,
  onOpenApp,
  onThemeChange
}: NavigationRailProps): React.JSX.Element {
  const [guideOpen, setGuideOpen] = useState(false)
  const mac = isMacPlatform()
  return (
    <nav
      aria-label="Strumenti"
      className="flex w-[88px] shrink-0 flex-col items-center gap-3 bg-surface-container pb-3 select-none"
    >
      <div
        data-testid="rail-drag-area"
        className={cn(
          'flex w-full shrink-0 items-end justify-center [-webkit-app-region:drag]',
          mac ? 'h-[76px]' : 'h-16'
        )}
      >
        <img src={logo} alt="" data-testid="rail-logo" className={mac ? 'size-8' : 'size-10'} />
      </div>
      {APPS.map((app) => (
        <RailItem
          key={app.id}
          data-testid={`nav-${app.id}`}
          icon={app.icon}
          label={app.label}
          active={app.id === active}
          pending={app.id !== active && pending.includes(app.id)}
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
      <AccountMenu theme={theme} onOpenApp={onOpenApp} onThemeChange={onThemeChange} />
      <GuideDialog open={guideOpen} onClose={() => setGuideOpen(false)} />
    </nav>
  )
}
