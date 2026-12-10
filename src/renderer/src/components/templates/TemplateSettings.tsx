import type { Dispatch } from 'react'

import { MAX_TEMPLATE_NAME_LENGTH, MAX_TEMPLATE_PATTERN_LENGTH } from '@shared/limits'
import type { TemplateDefinition } from '@shared/template'

import { PanelSelect } from '@renderer/components/templates/PanelSelect'
import { Icon } from '@renderer/components/ui/icon'
import { Switch } from '@renderer/components/ui/switch'
import { TextField } from '@renderer/components/ui/text-field'
import {
  type EditorAction,
  fileNameExample,
  type TemplateProblems
} from '@renderer/lib/template-editor'

const DEFAULT_NUMBERING_PATTERN = '{n}-{yyyy}'
const NO_NUMBERING = 'none'

type TemplateSettingsProps = {
  template: TemplateDefinition
  problems: TemplateProblems
  isDefault: boolean
  onDefaultChange: (isDefault: boolean) => void
  dispatch: Dispatch<EditorAction>
}

function AddChip({
  label,
  testId,
  onClick
}: {
  label: string
  testId: string
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className="state-layer inline-flex h-9 cursor-pointer items-center gap-2 rounded-[8px] border border-outline-variant pr-3.5 pl-2.5 text-sm font-medium text-on-surface-variant outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
    >
      <Icon name="add" size={18} />
      {label}
    </button>
  )
}

export function TemplateSettings({
  template,
  problems,
  isDefault,
  onDefaultChange,
  dispatch
}: TemplateSettingsProps): React.JSX.Element {
  const numbering = template.numbering
  const numberFields = template.fields.filter((field) => field.type !== 'checkbox')
  const append = (token: string): void => {
    const fileNamePattern = `${template.fileNamePattern.trimEnd()} ${token}`.trimStart()
    if (fileNamePattern.length <= MAX_TEMPLATE_PATTERN_LENGTH) {
      dispatch({ type: 'template-changed', changes: { fileNamePattern } })
    }
  }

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
      <TextField
        label="Nome del file"
        data-testid="template-file-name"
        maxLength={MAX_TEMPLATE_PATTERN_LENGTH}
        value={template.fileNamePattern}
        error={problems.fileName}
        supportingText={
          problems.fileName
            ? 'Scrivi come chiamare il file'
            : `Esempio: ${fileNameExample(template.fileNamePattern, template, new Date().getFullYear())}`
        }
        onChange={(event) =>
          dispatch({ type: 'template-changed', changes: { fileNamePattern: event.target.value } })
        }
      />
      <div className="flex flex-wrap gap-2">
        <AddChip label="Numero" testId="file-name-add-number" onClick={() => append('{n}')} />
        <AddChip label="Anno" testId="file-name-add-year" onClick={() => append('{yyyy}')} />
        {template.fields
          .filter((field) => field.type !== 'checkbox' && field.label.trim() !== '')
          .map((field) => (
            <AddChip
              key={field.id}
              label={field.label}
              testId={`file-name-add-${field.id}`}
              onClick={() => append(`{campo:${field.id}}`)}
            />
          ))}
      </div>
      <PanelSelect
        label="Numerazione"
        value={numbering?.fieldId ?? NO_NUMBERING}
        options={[
          { value: NO_NUMBERING, label: 'Nessuna' },
          ...numberFields.map((field) => ({ value: field.id, label: `Nel campo «${field.label}»` }))
        ]}
        testId="template-numbering"
        onValueChange={(fieldId) =>
          dispatch({
            type: 'template-changed',
            changes: {
              numbering:
                fieldId === NO_NUMBERING
                  ? undefined
                  : {
                      fieldId,
                      pattern: numbering?.pattern ?? DEFAULT_NUMBERING_PATTERN,
                      resetYearly: numbering?.resetYearly ?? true
                    }
            }
          })
        }
      />
      {numbering && (
        <>
          <TextField
            label="Come scrivere il numero"
            data-testid="template-numbering-pattern"
            maxLength={MAX_TEMPLATE_PATTERN_LENGTH}
            value={numbering.pattern}
            error={problems.numbering}
            supportingText="{n} è il numero, {n:3} lo scrive con tre cifre, {yyyy} è l'anno"
            onChange={(event) =>
              dispatch({
                type: 'template-changed',
                changes: { numbering: { ...numbering, pattern: event.target.value } }
              })
            }
          />
          <label className="flex cursor-pointer items-center gap-3 px-1 text-sm">
            <span className="flex-1 text-[15px] font-medium">Riparti da 1 ogni anno</span>
            <Switch
              data-testid="template-numbering-yearly"
              checked={numbering.resetYearly}
              onCheckedChange={(resetYearly) =>
                dispatch({
                  type: 'template-changed',
                  changes: { numbering: { ...numbering, resetYearly } }
                })
              }
            />
          </label>
        </>
      )}
    </div>
  )
}
