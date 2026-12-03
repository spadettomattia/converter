import { formatMegabytes } from '@shared/size'

import { FileRow } from '@renderer/components/FileRow'
import { formatFileCount } from '@renderer/lib/format'
import type { ImportedFile } from '@renderer/state/app-state'

type FileListProps = {
  files: ReadonlyArray<ImportedFile>
  selectedKey: string | null
  onSelect: (key: string) => void
  onRemove: (key: string) => void
}

export function FileList({
  files,
  selectedKey,
  onSelect,
  onRemove
}: FileListProps): React.JSX.Element | null {
  if (files.length === 0) {
    return null
  }
  const totalSize = files.reduce((sum, file) => sum + file.size, 0)

  return (
    <section className="space-y-2" aria-labelledby="imported-files-title">
      <div className="flex items-baseline justify-between">
        <h2 id="imported-files-title" className="text-sm font-semibold text-balance">
          File importati
        </h2>
        <p data-testid="files-summary" className="text-sm text-muted-foreground tabular-nums">
          {formatFileCount(files.length)} · {formatMegabytes(totalSize)}
        </p>
      </div>
      <ul
        role="listbox"
        aria-label="File importati"
        className="divide-y-[length:var(--hairline)] divide-border overflow-hidden rounded-lg border-hairline bg-surface"
      >
        {files.map((file) => (
          <FileRow
            key={file.key}
            file={file}
            selected={file.key === selectedKey}
            onSelect={onSelect}
            onRemove={onRemove}
          />
        ))}
      </ul>
    </section>
  )
}
