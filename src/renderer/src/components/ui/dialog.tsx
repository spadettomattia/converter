import * as DialogPrimitive from '@radix-ui/react-dialog'
import * as React from 'react'

import { Icon } from '@renderer/components/ui/icon'
import { cn } from '@renderer/lib/utils'

function Dialog(props: React.ComponentProps<typeof DialogPrimitive.Root>): React.JSX.Element {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger(
  props: React.ComponentProps<typeof DialogPrimitive.Trigger>
): React.JSX.Element {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogClose(props: React.ComponentProps<typeof DialogPrimitive.Close>): React.JSX.Element {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

type DialogContentProps = Omit<
  React.ComponentProps<typeof DialogPrimitive.Content>,
  'title' | 'children'
> & {
  title: string
  description?: string
  icon?: string
  actions?: React.ReactNode
  children?: React.ReactNode
}

function DialogContent({
  title,
  description,
  icon,
  actions,
  children,
  className,
  ...props
}: DialogContentProps): React.JSX.Element {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay
        data-slot="dialog-overlay"
        className="fixed inset-0 z-50 bg-scrim data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
      />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        aria-describedby={description ? undefined : ''}
        className={cn(
          'fixed top-[calc(50%+env(titlebar-area-height,0px)/2)] left-1/2 z-50 flex max-h-[calc(100vh-48px-env(titlebar-area-height,0px))] w-[560px] max-w-[calc(100vw-48px)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-xl bg-surface-container-high p-6 text-on-surface shadow-[0_8px_28px_rgb(0_0_0/0.25)] outline-none [--field-bg:var(--surface-container-high)] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95',
          className
        )}
        {...props}
      >
        {icon && <Icon name={icon} size={28} className="mx-auto text-primary" />}
        <DialogPrimitive.Title
          className={cn('text-center text-2xl font-medium', icon ? 'mt-3' : 'mt-0')}
        >
          {title}
        </DialogPrimitive.Title>
        {description && (
          <DialogPrimitive.Description className="mt-1.5 text-center text-sm text-on-surface-variant">
            {description}
          </DialogPrimitive.Description>
        )}
        {children && <div className="mt-2 min-h-0 overflow-y-auto pt-3">{children}</div>}
        {actions && <div className="mt-6 flex justify-end gap-2">{actions}</div>}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

export { Dialog, DialogClose, DialogContent, DialogTrigger }
