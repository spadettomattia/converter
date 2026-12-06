import * as React from 'react'

import { Icon } from '@renderer/components/ui/icon'
import { cn } from '@renderer/lib/utils'

type ActionCardProps = Omit<React.ComponentProps<'button'>, 'title' | 'children'> & {
  icon: string
  title: string
  description: string
  variant?: 'primary' | 'tonal'
  pending?: boolean
  pendingLabel?: string
}

function ActionCard({
  icon,
  title,
  description,
  variant = 'tonal',
  pending = false,
  pendingLabel,
  disabled = false,
  onClick,
  className,
  type = 'button',
  ...props
}: ActionCardProps): React.JSX.Element {
  const handleClick = (event: React.MouseEvent<HTMLButtonElement>): void => {
    if (pending) {
      return
    }
    onClick?.(event)
  }

  return (
    <button
      type={type}
      data-slot="action-card"
      data-variant={variant}
      aria-busy={pending || undefined}
      aria-disabled={pending || undefined}
      disabled={disabled}
      onClick={handleClick}
      className={cn(
        'state-layer relative flex min-h-[210px] cursor-pointer flex-col items-start gap-2.5 rounded-lg px-[22px] py-6 text-left outline-none transition-[background-color,box-shadow,color] focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:bg-on-surface/12 disabled:text-on-surface/38 aria-busy:cursor-progress',
        variant === 'primary'
          ? 'bg-primary text-on-primary'
          : 'bg-primary-container text-on-primary-container',
        className
      )}
      {...props}
    >
      <span
        className={cn(
          'flex size-14 items-center justify-center rounded-md',
          variant === 'primary' ? 'bg-on-primary/18' : 'bg-surface text-primary',
          disabled && 'bg-on-surface/12'
        )}
      >
        {pending ? (
          <Icon name="progress_activity" size={30} className="animate-spin" />
        ) : (
          <Icon name={icon} size={30} filled />
        )}
      </span>
      <span className="mt-1.5 text-[19px] font-semibold">
        {pending && pendingLabel ? pendingLabel : title}
      </span>
      <span className="text-sm leading-normal opacity-90">{description}</span>
      <Icon name="arrow_forward" size={24} className="absolute top-6 right-5" />
    </button>
  )
}

export { ActionCard }
