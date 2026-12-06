import * as TooltipPrimitive from '@radix-ui/react-tooltip'
import * as React from 'react'

import { cn } from '@renderer/lib/utils'

const TOOLTIP_DELAY_MS = 400

type TooltipProps = {
  content: React.ReactNode
  title?: string
  side?: React.ComponentProps<typeof TooltipPrimitive.Content>['side']
  className?: string
  children: React.ReactElement
}

function TooltipProvider(
  props: React.ComponentProps<typeof TooltipPrimitive.Provider>
): React.JSX.Element {
  return <TooltipPrimitive.Provider delayDuration={TOOLTIP_DELAY_MS} {...props} />
}

function Tooltip({
  content,
  title,
  side = 'bottom',
  className,
  children
}: TooltipProps): React.JSX.Element {
  return (
    <TooltipProvider>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            data-slot="tooltip-content"
            side={side}
            sideOffset={6}
            className={cn(
              'z-50 w-max max-w-[250px] rounded-[8px] bg-inverse-surface px-3.5 py-2.5 text-[13px] leading-[1.45] text-inverse-on-surface shadow-[0_4px_12px_rgb(0_0_0/0.25)] data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0 data-[state=instant-open]:animate-in data-[state=instant-open]:fade-in-0',
              className
            )}
          >
            {title && <b className="block font-semibold">{title}</b>}
            {content}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipProvider>
  )
}

export { Tooltip, TooltipProvider }
