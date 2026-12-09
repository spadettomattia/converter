import type { ReactNode } from 'react'

import { hashIndex, initialsOf } from '@renderer/lib/format'
import { cn } from '@renderer/lib/utils'

const AVATAR_TONES = [
  'bg-primary-container text-on-primary-container',
  'bg-tertiary-container text-on-tertiary-container',
  'bg-success-container text-success'
] as const

export function Avatar({
  className,
  children
}: {
  className: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-11 shrink-0 items-center justify-center rounded-full text-base font-semibold',
        className
      )}
    >
      {children}
    </span>
  )
}

export function SenderAvatar({ label }: { label: string }): React.JSX.Element {
  return (
    <Avatar className={AVATAR_TONES[hashIndex(label, AVATAR_TONES.length)]}>
      {initialsOf(label)}
    </Avatar>
  )
}
