import type { Dispatch } from 'react'

import { MAX_TEMPLATE_NAME_LENGTH } from '@shared/limits'
import type { TemplateDefinition } from '@shared/template'

import { FileNameSettings } from '@renderer/apps/templates/components/FileNameSettings'
import { NumberingSettings } from '@renderer/apps/templates/components/NumberingSettings'
import { Switch } from '@renderer/components/ui/switch'
import { TextField } from '@renderer/components/ui/text-field'
import type { EditorAction, TemplateProblems } from '@renderer/lib/template-editor'

type TemplateSettingsProps = {
  template: TemplateDefinition
  problems: TemplateProblems
  isDefault: boolean
  onDefaultChange: (isDefault: boolean) => void
  dispatch: Dispatch<EditorAction>
}

export function TemplateSettings({
  template,
  problems,
  isDefault,
  onDefaultChange,
  dispatch
}: TemplateSettingsProps): React.JSX.Element {
  return (
    <div
      data-testid="template-settings"
      className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pt-2 [&>*]:shrink-0"
    >
      <TextField
        label="Nome del modello"
        data-testid="template-name"
        maxLength={MAX_TEMPLATE_NAME_LENGTH}
        value={template.name}
        error={problems.name}
        supportingText={problems.name ? 'Dai un nome al modello per salvarlo' : undefined}
        onChange={(event) =>
          dispatch({ type: 'template-changed', changes: { name: event.target.value } })
        }
      />
      <label className="flex cursor-pointer items-center gap-3 px-1 text-sm">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[15px] font-medium">Modello predefinito</span>
          <span className="text-on-surface-variant">
            Proposto per primo quando metti un&apos;email su Drive
          </span>
        </span>
        <Switch
          data-testid="template-default"
          checked={isDefault}
          onCheckedChange={onDefaultChange}
        />
      </label>
      <h3 className="mt-2 px-1 text-sm font-semibold">Numero progressivo</h3>
      <NumberingSettings template={template} invalid={problems.numbering} dispatch={dispatch} />
      <h3 className="mt-2 px-1 text-sm font-semibold">Nome del file</h3>
      <FileNameSettings template={template} invalid={problems.fileName} dispatch={dispatch} />
    </div>
  )
}
