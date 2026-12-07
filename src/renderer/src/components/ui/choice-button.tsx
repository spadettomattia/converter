import * as React from 'react'

import { Icon } from '@renderer/components/ui/icon'
import { cn } from '@renderer/lib/utils'

type ChoiceButtonProps = Omit<React.ComponentProps<'button'>, 'title' | 'children'> & {
  icon: string
  title: string
  description?: string
  variant?: 'primary' | 'tonal'
  pending?: boolean
}

function ChoiceButton({
  icon,
  title,
  description,
  variant = 'tonal',
  pending = false,
  disabled = false,
  onClick,
  className,
  type = 'button',
  ...props
}: ChoiceButtonProps): React.JSX.Element {
  const handleClick = (event: React.MouseEvent<HTMLButtonElement>): void => {
    if (!pending) {
      onClick?.(event)
    }
  }

  return (
    <button
      type={type}
      data-slot="choice-button"
      data-variant={variant}
      aria-busy={pending || undefined}
      disabled={disabled}
      onClick={handleClick}
      className={cn(
        'state-layer flex min-h-[76px] w-full cursor-pointer items-center gap-4 rounded-lg px-5 py-3.5 text-left outline-none transition-[background-color,box-shadow,color] focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:bg-on-surface/12 disabled:text-on-surface/38 aria-busy:cursor-progress',
        variant === 'primary'
          ? 'bg-primary text-on-primary'
          : 'border border-outline-variant bg-surface-container-low text-on-surface',
        className
      )}
      {...props}
    >
      <Icon
        name={pending ? 'progress_activity' : icon}
        size={30}
        filled={!pending}
        className={cn('shrink-0', pending && 'animate-spin', variant === 'tonal' && 'text-primary')}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-lg leading-snug font-semibold break-words">{title}</span>
        {description && (
          <span className="text-[15px] leading-snug break-words opacity-85">{description}</span>
        )}
      </span>
      <Icon name="arrow_forward" size={24} className="shrink-0" />
    </button>
  )
}

export { ChoiceButton }
