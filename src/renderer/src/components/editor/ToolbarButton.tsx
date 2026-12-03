import type { ComponentProps } from 'react'

import { Button } from '@renderer/components/ui/button'
import { cn } from '@renderer/lib/utils'

type ToolbarButtonProps = Omit<ComponentProps<typeof Button>, 'variant' | 'size'> & {
  label: string
  testId: string
  active?: boolean
}

export function ToolbarButton({
  label,
  testId,
  active,
  className,
  children,
  ...props
}: ToolbarButtonProps): React.JSX.Element {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      aria-pressed={active}
      data-testid={testId}
      className={cn('size-8', active && 'bg-accent', className)}
      {...props}
    >
      {children}
    </Button>
  )
}
