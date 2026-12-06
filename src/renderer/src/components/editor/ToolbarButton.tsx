import type { ComponentProps } from 'react'

import { Icon } from '@renderer/components/ui/icon'
import { Tooltip } from '@renderer/components/ui/tooltip'
import { cn } from '@renderer/lib/utils'

type ToolbarButtonProps = Omit<ComponentProps<'button'>, 'children'> & {
  label: string
  description: string
  icon: string
  testId: string
  active?: boolean
}

export function ToolbarButton({
  label,
  description,
  icon,
  testId,
  active = false,
  className,
  ...props
}: ToolbarButtonProps): React.JSX.Element {
  return (
    <Tooltip title={label} content={description}>
      <button
        type="button"
        aria-pressed={active}
        data-testid={testId}
        className={cn(
          'state-layer flex min-w-[84px] cursor-pointer flex-col items-center gap-1 rounded-md px-1.5 py-2 text-[12.5px] font-medium text-on-surface outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:text-on-surface/38',
          active && 'bg-secondary-container text-on-secondary-container',
          className
        )}
        {...props}
      >
        <Icon name={icon} size={26} />
        <span>{label}</span>
      </button>
    </Tooltip>
  )
}
