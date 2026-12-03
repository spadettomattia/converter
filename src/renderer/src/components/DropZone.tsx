import { FileUp, FolderOpen } from 'lucide-react'
import { useState, type DragEvent } from 'react'

import { Button } from '@renderer/components/ui/button'

type DropZoneProps = {
  onFilesDropped: (files: ReadonlyArray<File>) => void
  onBrowse: () => void
}

export function DropZone({ onFilesDropped, onBrowse }: DropZoneProps): React.JSX.Element {
  const [dragging, setDragging] = useState(false)

  function handleDragOver(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault()
    setDragging(true)
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>): void {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) {
      return
    }
    setDragging(false)
  }

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault()
    setDragging(false)
    const files = Array.from(event.dataTransfer.files)
    if (files.length > 0) {
      onFilesDropped(files)
    }
  }

  return (
    <div
      data-testid="drop-zone"
      data-dragging={dragging}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="flex flex-col items-center gap-4 rounded-lg border-2 border-dashed border-primary/40 bg-primary/5 px-6 py-10 text-center transition-[background-color,border-color] data-[dragging=true]:border-primary data-[dragging=true]:bg-primary/12"
    >
      <span className="flex size-12 items-center justify-center rounded-lg border-hairline bg-white text-primary">
        <FileUp className="size-6" aria-hidden />
      </span>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-balance">Trascina qui i tuoi file .eml</h2>
        <p className="text-sm text-pretty text-muted-foreground">
          Oppure sceglili dal computer. Puoi importarne più di uno.
        </p>
      </div>
      <Button variant="outline" onClick={onBrowse}>
        <FolderOpen />
        Sfoglia file
      </Button>
    </div>
  )
}
