import type { ReactNode } from 'react'

import { ScreenFooter } from '@renderer/components/ScreenFooter'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'

export type StepBack = {
  readonly testId: string
  readonly disabled?: boolean
  readonly onClick: () => void
}

type StepLayoutProps = {
  aside?: ReactNode
  back: StepBack
  actions?: ReactNode
  children: ReactNode
}

export function StepLayout({ aside, back, actions, children }: StepLayoutProps): React.JSX.Element {
  const body = <section className="flex min-w-0 flex-col gap-4">{children}</section>

  return (
    <>
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-7 pt-1 pb-6">
        {aside ? (
          <div className="grid grid-cols-[360px_minmax(0,1fr)] gap-7">
            {aside}
            {body}
          </div>
        ) : (
          <div className="mx-auto w-full max-w-[640px] pt-5">{body}</div>
        )}
      </main>
      <ScreenFooter
        start={
          <Button
            variant="text"
            size="lg"
            data-testid={back.testId}
            disabled={back.disabled}
            onClick={back.onClick}
          >
            <Icon name="arrow_back" size={20} />
            Indietro
          </Button>
        }
      >
        {actions}
      </ScreenFooter>
    </>
  )
}
