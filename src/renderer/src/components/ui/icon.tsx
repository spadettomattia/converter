import * as React from 'react'

import { cn } from '@renderer/lib/utils'

type IconProps = Omit<React.ComponentProps<'span'>, 'children'> & {
  name: string
  filled?: boolean
  size?: number
}

const DEFAULT_ICON_SIZE = 24

function Icon({
  name,
  filled = false,
  size = DEFAULT_ICON_SIZE,
  className,
  style,
  ...props
}: IconProps): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      data-slot="icon"
      className={cn(
        'material-symbols-rounded inline-block size-[1em] shrink-0 -translate-y-[0.04em] overflow-hidden leading-none select-none',
        className
      )}
      style={{ fontSize: size, fontVariationSettings: `'FILL' ${filled ? 1 : 0}`, ...style }}
      {...props}
    >
      {name}
    </span>
  )
}

export { Icon }
