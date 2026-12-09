import type { ReactNode } from 'react'

import { cn } from '@renderer/lib/utils'

type GuideSectionProps = {
  id: string
  title: string
  lead: ReactNode
  children?: ReactNode
}

export function GuideSection({ id, title, lead, children }: GuideSectionProps): React.JSX.Element {
  return (
    <section id={id} data-testid={id} aria-label={title} className="scroll-mt-4 pt-10">
      <h3 className="text-[24px] leading-tight font-semibold tracking-tight">{title}</h3>
      <p className="mt-1.5 mb-5 max-w-[680px] text-base text-on-surface-variant">{lead}</p>
      {children}
    </section>
  )
}

export function GuideSteps({ children }: { children: ReactNode }): React.JSX.Element {
  return <ol className="flex list-none flex-col gap-4 p-0 [counter-reset:step]">{children}</ol>
}

type GuideStepProps = {
  title: string
  children: ReactNode
  picture?: ReactNode
}

export function GuideStep({ title, children, picture }: GuideStepProps): React.JSX.Element {
  return (
    <li
      data-testid="guide-step"
      className={cn(
        'grid items-center gap-6 rounded-[28px] bg-surface-container-low p-6 [counter-increment:step]',
        picture ? 'grid-cols-[1fr_1.1fr]' : 'grid-cols-1'
      )}
    >
      <div className="flex flex-col gap-2 text-[15px] leading-relaxed text-on-surface-variant">
        <h4 className="mb-1 flex items-center gap-3.5 text-xl leading-snug font-semibold text-on-surface before:flex before:size-11 before:shrink-0 before:items-center before:justify-center before:rounded-full before:bg-primary before:text-lg before:text-on-primary before:content-[counter(step)]">
          {title}
        </h4>
        {children}
      </div>
      {picture}
    </li>
  )
}

export function GuideImage({ src, alt }: { src: string; alt: string }): React.JSX.Element {
  return <img src={src} alt={alt} className="block h-auto w-full rounded-lg" />
}

export function GuidePreview({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none flex min-h-[140px] flex-col items-center justify-center gap-3 rounded-lg border border-outline-variant bg-surface p-6 select-none"
    >
      {children}
    </div>
  )
}

export function Key({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <span className="rounded-[8px] bg-secondary-container px-2 py-0.5 font-semibold whitespace-nowrap text-on-secondary-container">
      {children}
    </span>
  )
}
