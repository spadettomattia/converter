import { Icon } from '@renderer/components/ui/icon'

const SKELETON_ROWS = 3

export function EmptyState(): React.JSX.Element {
  return (
    <div
      data-testid="empty-state"
      className="flex flex-col items-center gap-2 px-6 py-10 text-center"
    >
      <Icon name="inbox" size={48} className="text-on-surface-variant" />
      <p className="text-lg font-medium">Non ho trovato nessuna email in questa cartella</p>
      <p className="max-w-[460px] text-sm leading-relaxed text-on-surface-variant">
        Per scaricare un&apos;email da Gmail: apri l&apos;email, premi i tre puntini (⋮) in alto a
        destra e scegli <b>Scarica messaggio</b>. Poi torna qui.
      </p>
    </div>
  )
}

export function LoadingState(): React.JSX.Element {
  return (
    <div data-testid="list-loading" role="status" aria-label="Caricamento in corso">
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <div key={index} className="flex animate-pulse items-center gap-[18px] px-[18px] py-3.5">
          <span className="size-12 rounded-full bg-surface-container-highest" />
          <div className="flex-1 space-y-2">
            <span className="block h-4 w-2/5 rounded-full bg-surface-container-highest" />
            <span className="block h-3 w-1/4 rounded-full bg-surface-container-highest" />
          </div>
          <span className="h-12 w-32 rounded-full bg-surface-container-highest" />
        </div>
      ))}
    </div>
  )
}

export function GroupTitle({ children }: { children: string }): React.JSX.Element {
  return (
    <h3 className="px-[18px] pt-2 pb-1 text-[13px] font-semibold text-on-surface-variant">
      {children}
    </h3>
  )
}
