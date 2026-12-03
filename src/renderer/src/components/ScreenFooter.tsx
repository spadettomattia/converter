import type { ReactNode } from 'react'

type ScreenFooterProps = {
  start?: ReactNode
  children: ReactNode
}

export function ScreenFooter({ start, children }: ScreenFooterProps): React.JSX.Element {
  return (
    <footer className="flex items-center justify-between gap-4 border-t-[length:var(--hairline)] bg-surface px-6 py-3">
      <div className="flex items-center gap-3">{start}</div>
      <div className="flex items-center gap-3">{children}</div>
    </footer>
  )
}
