import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { Switch } from '@renderer/components/ui/switch'
import { formatLabel } from '@renderer/lib/format-choices'
import { countFileAttachments, formatAttachmentCount } from '@renderer/lib/format'
import type { Preferences, ReadyFile } from '@renderer/state/app-state'

type FormCardProps = {
  file: ReadyFile
  templateName: string | null
  fileName: string | null
  preferences: Preferences
  disabled: boolean
  onPreferencesChange: (preferences: Partial<Preferences>) => void
  onBackToForm: () => void
}

function ToggleRow({
  icon,
  title,
  text,
  testId,
  checked,
  disabled,
  onChange
}: {
  icon: string
  title: string
  text: string
  testId: string
  checked: boolean
  disabled: boolean
  onChange: (checked: boolean) => void
}): React.JSX.Element {
  return (
    <label className="flex w-full cursor-pointer items-center gap-3 text-sm">
      <Icon name={icon} size={20} className="text-on-surface-variant" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium text-on-surface">{title}</span>
        <span className="text-[13px] text-on-surface-variant">{text}</span>
      </span>
      <Switch
        data-testid={testId}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    </label>
  )
}

export function FormCard({
  file,
  templateName,
  fileName,
  preferences,
  disabled,
  onPreferencesChange,
  onBackToForm
}: FormCardProps): React.JSX.Element {
  const attachments = countFileAttachments(file.document.attachments)

  return (
    <aside
      data-testid="form-card"
      className="flex w-[348px] shrink-0 flex-col items-start gap-4 overflow-y-auto rounded-xl bg-surface-container-low p-4"
    >
      <div className="flex w-full items-center gap-3 rounded-lg bg-primary-container px-4 py-3 text-on-primary-container">
        <Icon name="assignment" size={24} filled />
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[15px] font-semibold">
            {templateName ?? 'Modulo compilato'}
          </b>
          <span className="block truncate text-sm" data-testid="form-file-name">
            {fileName ?? ' '}
          </span>
        </span>
      </div>
      <ToggleRow
        icon="mail"
        title="Metto anche la segnalazione"
        text={`L'email come ${formatLabel(preferences.format)}, accanto al modulo`}
        testId="form-include-report"
        checked={preferences.includeReport}
        disabled={disabled}
        onChange={(includeReport) => onPreferencesChange({ includeReport })}
      />
      {attachments > 0 && (
        <ToggleRow
          icon="attach_file"
          title="Metto anche gli allegati"
          text={formatAttachmentCount(attachments)}
          testId="form-include-attachments"
          checked={preferences.includeAttachments}
          disabled={disabled}
          onChange={(includeAttachments) => onPreferencesChange({ includeAttachments })}
        />
      )}
      <Button
        variant="outlined"
        className="mt-auto w-full"
        data-testid="form-back"
        disabled={disabled}
        onClick={onBackToForm}
      >
        <Icon name="edit_document" size={20} />
        Torna al modulo
      </Button>
    </aside>
  )
}
