import { FormThumbnail } from '@renderer/components/fill/FormThumbnail'
import { Icon } from '@renderer/components/ui/icon'
import { Switch } from '@renderer/components/ui/switch'
import { TextField } from '@renderer/components/ui/text-field'
import { formatLabel } from '@renderer/lib/format-choices'
import { countFileAttachments, formatAttachmentCount } from '@renderer/lib/format'
import type { FillDraft, Preferences, ReadyFile } from '@renderer/state/app-state'
import { MAX_TEMPLATE_PATTERN_LENGTH } from '@shared/limits'
import type { TemplateDefinition } from '@shared/template'

type FormCardProps = {
  file: ReadyFile
  fill: FillDraft
  template: TemplateDefinition | null
  proposedName: string | null
  preferences: Preferences
  disabled: boolean
  onPreferencesChange: (preferences: Partial<Preferences>) => void
  onFileNameChange: (fileName: string) => void
}

const PDF_EXTENSION = /\.pdf$/i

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
  fill,
  template,
  proposedName,
  preferences,
  disabled,
  onPreferencesChange,
  onFileNameChange
}: FormCardProps): React.JSX.Element {
  const attachments = countFileAttachments(file.document.attachments)
  const proposedBase = proposedName?.replace(PDF_EXTENSION, '') ?? ''
  const page = template?.pages[0]

  return (
    <aside
      data-testid="form-card"
      className="flex w-[348px] shrink-0 flex-col items-start gap-4 overflow-y-auto rounded-xl bg-surface-container-low p-4"
    >
      <div className="flex w-full items-center gap-3 rounded-lg bg-primary-container px-4 py-3 text-on-primary-container">
        <Icon name="assignment" size={24} filled />
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[15px] font-semibold">
            {template?.name ?? 'Modulo compilato'}
          </b>
          <span className="block truncate text-sm">Ecco come verrà</span>
        </span>
      </div>
      {page && (
        <FormThumbnail
          templateId={fill.templateId}
          values={fill.values}
          pageWidth={page.width}
          pageHeight={page.height}
        />
      )}
      <div className="w-full">
        <TextField
          label="Nome del file"
          data-testid="form-file-name"
          maxLength={MAX_TEMPLATE_PATTERN_LENGTH}
          disabled={disabled}
          value={fill.fileName ?? proposedBase}
          supportingText="Si salva come PDF"
          onChange={(event) =>
            onFileNameChange(event.target.value === proposedBase ? '' : event.target.value)
          }
        />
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
    </aside>
  )
}
