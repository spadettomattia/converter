import { Button } from '@renderer/components/ui/button'

type DriveFolderRowProps = {
  folderName: string | null
  disabled: boolean
  onPick: () => void
}

export function DriveFolderRow({
  folderName,
  disabled,
  onPick
}: DriveFolderRowProps): React.JSX.Element {
  const label = folderName === null ? 'Nessuna cartella scelta' : `Cartella: ${folderName}`

  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <span className="min-w-0 truncate" title={label} data-testid="drive-folder">
        {label}
      </span>
      <Button
        variant="link"
        className="h-auto shrink-0 p-0 text-xs"
        disabled={disabled}
        onClick={onPick}
        data-testid="drive-pick"
      >
        {folderName === null ? 'Scegli' : 'Cambia'}
      </Button>
    </div>
  )
}
