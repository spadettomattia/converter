import * as React from 'react'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { cn } from '@renderer/lib/utils'

type BannerProps = Omit<React.ComponentProps<'div'>, 'children'> & {
  variant?: 'error' | 'info'
  icon?: string
  actionLabel?: string
  actionDisabled?: boolean
  onAction?: () => void
  children: React.ReactNode
}

const DEFAULT_ICONS = { error: 'error', info: 'info' } as const

function Banner({
  variant = 'error',
  icon,
  actionLabel,
  actionDisabled,
  onAction,
  className,
  children,
  ...props
}: BannerProps): React.JSX.Element {
  return (
    <div
      data-slot="banner"
      data-variant={variant}
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-center gap-3 rounded-md px-4 py-3 text-sm',
        variant === 'error'
          ? 'bg-error-container text-on-error-container'
          : 'bg-primary-container text-on-primary-container',
        className
      )}
      {...props}
    >
      <Icon name={icon ?? DEFAULT_ICONS[variant]} size={24} filled />
      <div className="min-w-0 flex-1 leading-normal">{children}</div>
      {actionLabel && (
        <Button
          variant="text"
          size="sm"
          className="text-current"
          disabled={actionDisabled}
          onClick={onAction}
        >
          {actionLabel}
        </Button>
      )}
    </div>
  )
}

export { Banner }
