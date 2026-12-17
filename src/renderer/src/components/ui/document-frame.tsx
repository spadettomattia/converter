import * as DialogPrimitive from '@radix-ui/react-dialog'
import { createContext, useContext, useRef } from 'react'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { Tooltip } from '@renderer/components/ui/tooltip'
import { printElement } from '@renderer/lib/print-document'

export type DocumentFrameMode = 'dialog' | 'panel'

type DocumentFrameProps = {
  mode?: DocumentFrameMode
  testId: string
  printTitle: string
  actions: React.ReactNode
  children: React.ReactNode
  onClose: () => void
}

type FrameContext = {
  readonly mode: DocumentFrameMode
  readonly bodyRef: React.RefObject<HTMLDivElement | null>
}

const FrameContext = createContext<FrameContext>({ mode: 'dialog', bodyRef: { current: null } })

export function DocumentFrameBody({
  className,
  children
}: {
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  const { bodyRef } = useContext(FrameContext)
  return (
    <div ref={bodyRef} data-testid="document-frame-body" className={className}>
      {children}
    </div>
  )
}

export function DocumentFrameTitle({
  className,
  children
}: {
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  const { mode } = useContext(FrameContext)
  return mode === 'dialog' ? (
    <DialogPrimitive.Title className={className}>{children}</DialogPrimitive.Title>
  ) : (
    <h2 className={className}>{children}</h2>
  )
}

type FrameBarsProps = Omit<DocumentFrameProps, 'mode' | 'testId' | 'printTitle'> & {
  onPrint: () => void
}

function FrameBars({ actions, children, onClose, onPrint }: FrameBarsProps): React.JSX.Element {
  return (
    <>
      <div className="flex h-14 shrink-0 items-center border-b border-outline-variant px-2">
        <Tooltip content="Chiudi">
          <Button
            variant="text"
            size="icon"
            aria-label="Chiudi"
            data-testid="document-frame-close"
            className="text-on-surface-variant"
            onClick={onClose}
          >
            <Icon name="close" size={22} />
          </Button>
        </Tooltip>
      </div>
      {children}
      <div className="flex min-h-16 shrink-0 flex-wrap items-center gap-2 border-t border-outline-variant px-4 py-2">
        <Button variant="text" data-testid="document-print" onClick={onPrint}>
          <Icon name="print" size={20} />
          Stampa
        </Button>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">{actions}</div>
      </div>
    </>
  )
}

export function DocumentFrame({
  mode = 'dialog',
  testId,
  printTitle,
  ...rest
}: DocumentFrameProps): React.JSX.Element {
  const bodyRef = useRef<HTMLDivElement>(null)
  const bars: FrameBarsProps = {
    ...rest,
    onPrint: () => {
      if (bodyRef.current) {
        printElement(bodyRef.current, printTitle)
      }
    }
  }
  const context: FrameContext = { mode, bodyRef }
  if (mode === 'panel') {
    return (
      <FrameContext.Provider value={context}>
        <aside
          data-testid={testId}
          data-mode="panel"
          className="flex min-h-0 min-w-0 flex-[1.5] flex-col overflow-hidden rounded-xl bg-surface-container-low text-on-surface"
        >
          <FrameBars {...bars} />
        </aside>
      </FrameContext.Provider>
    )
  }
  return (
    <FrameContext.Provider value={context}>
      <DialogPrimitive.Root open onOpenChange={(open) => !open && rest.onClose()}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay
            data-slot="dialog-overlay"
            className="fixed inset-0 z-50 bg-scrim data-[state=open]:animate-in data-[state=open]:fade-in-0"
          />
          <DialogPrimitive.Content
            data-testid={testId}
            data-mode="dialog"
            aria-describedby={undefined}
            tabIndex={-1}
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              if (event.currentTarget instanceof HTMLElement) {
                event.currentTarget.focus()
              }
            }}
            className="fixed top-[calc(50%+env(titlebar-area-height,0px)/2)] left-1/2 z-50 flex h-[calc(100vh-48px-env(titlebar-area-height,0px))] w-[min(960px,calc(100vw-48px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl bg-surface-container-low text-on-surface shadow-[0_8px_28px_rgb(0_0_0/0.25)] outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
          >
            <FrameBars {...bars} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </FrameContext.Provider>
  )
}
