import type { ReactNode } from 'react'

type ScreenFooterProps = {
  start?: ReactNode
  children?: ReactNode
}

export function ScreenFooter({ start, children }: ScreenFooterProps): React.JSX.Element {
  return (
    <footer className="flex items-center gap-3 border-t border-outline-variant bg-surface px-7 py-4">
      {start}
      {children && <div className="ml-auto flex items-center gap-3">{children}</div>}
    </footer>
  )
}
