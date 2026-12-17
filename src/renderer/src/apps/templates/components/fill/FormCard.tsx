import { FormThumbnail } from '@renderer/apps/templates/components/fill/FormThumbnail'
import { Icon } from '@renderer/components/ui/icon'
import { TextField } from '@renderer/components/ui/text-field'
import type { FillDraft } from '@renderer/state/app-state'
import { MAX_TEMPLATE_PATTERN_LENGTH } from '@shared/limits'
import type { TemplateDefinition } from '@shared/template'

type FormCardProps = {
  fill: FillDraft
  template: TemplateDefinition | null
  proposedName: string | null
  disabled: boolean
  onFileNameChange: (fileName: string) => void
}

const PDF_EXTENSION = /\.pdf$/i

export function FormCard({
  fill,
  template,
  proposedName,
  disabled,
  onFileNameChange
}: FormCardProps): React.JSX.Element {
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
    </aside>
  )
}
