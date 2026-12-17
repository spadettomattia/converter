import type { JSONContent } from '@tiptap/core'

import { DocumentPreview } from '@renderer/apps/email/components/DocumentPreview'
import { FormatMenu } from '@renderer/apps/email/components/FormatMenu'
import { formatIcon, formatLabel } from '@renderer/lib/format-choices'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { countFileAttachments, formatAttachmentCount } from '@renderer/lib/format'
import { documentFileName } from '@renderer/lib/output-formats'
import type { Preferences, ReadyFile } from '@renderer/state/app-state'

type DocumentCardProps = {
  file: ReadyFile
  content: JSONContent
  preferences: Preferences
  disabled: boolean
  onPreferencesChange: (preferences: Partial<Preferences>) => void
  onEdit: () => void
}

export function DocumentCard({
  file,
  content,
  preferences,
  disabled,
  onPreferencesChange,
  onEdit
}: DocumentCardProps): React.JSX.Element {
  const fileName = documentFileName(file.document.subject || file.name, preferences.format)
  const attachments = countFileAttachments(file.document.attachments)

  return (
    <aside
      data-testid="document-card"
      className="flex w-[348px] shrink-0 flex-col items-center gap-3 overflow-y-auto rounded-xl bg-surface-container-low p-4"
    >
      <DocumentPreview content={content} documentName={fileName} />
      <p className="flex w-full items-center gap-2 text-[15px] font-semibold">
        <Icon name={formatIcon(preferences.format)} size={22} className="text-primary" />
        <span className="truncate" data-testid="document-file-name">
          {fileName}
        </span>
      </p>
      <div className="flex w-full items-center gap-2 text-sm">
        <Icon name="description" size={20} className="text-on-surface-variant" />
        <span className="flex-1">
          Lo salvo come <b>{formatLabel(preferences.format)}</b>
        </span>
        <FormatMenu preferences={preferences} onChange={onPreferencesChange} />
      </div>
      {preferences.includeAttachments && attachments > 0 && (
        <p className="flex w-full items-center gap-2 text-sm">
          <Icon name="attach_file" size={20} className="text-on-surface-variant" />
          <span>
            Metto anche <b>{formatAttachmentCount(attachments)}</b> nella stessa cartella
          </span>
        </p>
      )}
      <Button
        variant="outlined"
        className="mt-auto w-full"
        data-testid="document-edit"
        disabled={disabled}
        onClick={onEdit}
      >
        <Icon name="edit_document" size={20} />
        Modifica il testo prima
      </Button>
    </aside>
  )
}
