export function ScreenFallback(): React.JSX.Element {
  return (
    <div
      role="status"
      aria-label="Caricamento in corso"
      data-testid="screen-loading"
      className="flex min-h-0 flex-1 items-center justify-center"
    >
      <span className="size-10 animate-spin rounded-full border-4 border-secondary-container border-t-primary" />
    </div>
  )
}
