import { useState, type DragEvent } from 'react'

import { Icon } from '@renderer/components/ui/icon'

type DropAreaProps = {
  onFilesDropped: (files: ReadonlyArray<File>) => void
  onBrowse: () => void
}

export function DropArea({ onFilesDropped, onBrowse }: DropAreaProps): React.JSX.Element {
  const [dragging, setDragging] = useState(false)

  function handleDragOver(event: DragEvent<HTMLButtonElement>): void {
    event.preventDefault()
    setDragging(true)
  }

  function handleDragLeave(event: DragEvent<HTMLButtonElement>): void {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) {
      return
    }
    setDragging(false)
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>): void {
    event.preventDefault()
    setDragging(false)
    const files = Array.from(event.dataTransfer.files)
    if (files.length > 0) {
      onFilesDropped(files)
    }
  }

  return (
    <button
      type="button"
      data-testid="drop-zone"
      data-dragging={dragging}
      onClick={onBrowse}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="state-layer mt-3.5 mb-4 flex shrink-0 cursor-pointer items-center justify-center gap-3 rounded-[20px] border-2 border-dashed border-outline-variant p-4 text-[15px] text-on-surface-variant outline-none transition-[background-color,border-color] focus-visible:ring-[3px] focus-visible:ring-ring/40 data-[dragging=true]:border-primary data-[dragging=true]:bg-primary-container"
    >
      <Icon name="upload_file" size={24} />
      <span>
        Hai il file da un&apos;altra parte? <b>Trascinalo qui</b> oppure <b>clicca per cercarlo</b>
      </span>
    </button>
  )
}
