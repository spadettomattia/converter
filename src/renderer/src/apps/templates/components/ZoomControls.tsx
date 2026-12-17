import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import type { PageZoom } from '@renderer/apps/templates/hooks/use-page-zoom'
import { MAX_SCALE, MIN_SCALE } from '@renderer/lib/page-zoom'
import { cn } from '@renderer/lib/utils'

type ZoomControlsProps = {
  zoom: PageZoom
  className?: string
}

export function ZoomControls({ zoom, className }: ZoomControlsProps): React.JSX.Element {
  return (
    <div
      className={cn(
        'flex items-center gap-1 rounded-full bg-surface-container-high p-1 shadow-[0_1px_2px_rgb(0_0_0/0.2)]',
        className
      )}
    >
      <Button
        variant="text"
        size="icon"
        aria-label="Riduci (Ctrl −)"
        title="Riduci (Ctrl −)"
        data-testid="zoom-out"
        className="text-on-surface-variant"
        disabled={zoom.scale <= MIN_SCALE}
        onClick={() => zoom.apply('out')}
      >
        <Icon name="remove" size={20} />
      </Button>
      <span data-testid="zoom-value" className="min-w-11 text-center text-sm font-medium">
        {Math.round(zoom.scale * 100)}%
      </span>
      <Button
        variant="text"
        size="icon"
        aria-label="Ingrandisci (Ctrl +)"
        title="Ingrandisci (Ctrl +)"
        data-testid="zoom-in"
        className="text-on-surface-variant"
        disabled={zoom.scale >= MAX_SCALE}
        onClick={() => zoom.apply('in')}
      >
        <Icon name="add" size={20} />
      </Button>
      <Button
        variant="text"
        size="icon"
        aria-label="Adatta alla larghezza (Ctrl 0)"
        title="Adatta alla larghezza (Ctrl 0)"
        data-testid="zoom-fit"
        data-active={zoom.fitted || undefined}
        className={cn(
          'text-on-surface-variant',
          zoom.fitted && 'bg-secondary-container text-on-secondary-container'
        )}
        onClick={() => zoom.apply('fit')}
      >
        <Icon name="fit_page_width" size={20} />
      </Button>
    </div>
  )
}
