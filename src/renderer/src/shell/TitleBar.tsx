import { isMacPlatform } from '@renderer/lib/shortcuts'

/**
 * Drag strip that leaves room for the Windows caption buttons. On macOS the traffic lights sit
 * in the navigation rail and the top app bar is draggable, so the strip is not needed.
 */
export function TitleBar(): React.JSX.Element | null {
  if (isMacPlatform()) {
    return null
  }
  return (
    <div data-testid="title-bar" className="h-8 shrink-0 select-none [-webkit-app-region:drag]" />
  )
}
