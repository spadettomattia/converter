import type { Dispatch } from 'react'

import {
  TEMPLATE_DATE_FORMATS,
  TEMPLATE_FIELD_TYPES,
  type TemplateAlignment,
  type TemplateDateFormat,
  type TemplateField,
  type TemplateFieldType,
  type TemplatePrefill,
  type TemplatePrefillKind
} from '@shared/template'
import {
  MAX_TEMPLATE_FIELD_LABEL_LENGTH,
  MAX_TEMPLATE_FIELD_LINES,
  MAX_TEMPLATE_FIXED_VALUE_LENGTH,
  MAX_TEMPLATE_FONT_SIZE,
  MIN_TEMPLATE_FONT_SIZE
} from '@shared/limits'

import { NumberField } from '@renderer/apps/templates/components/NumberField'
import { PanelSelect } from '@renderer/apps/templates/components/PanelSelect'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { SegmentedButton } from '@renderer/components/ui/segmented-button'
import { Switch } from '@renderer/components/ui/switch'
import { TextField } from '@renderer/components/ui/text-field'
import {
  type EditorAction,
  FIELD_KINDS,
  type FieldChanges,
  lineSpacingOf,
  MAX_LINE_SPACING,
  MIN_LINE_SPACING,
  withLines,
  withLineSpacing
} from '@renderer/lib/template-editor'

const PREFILL_LABELS: Readonly<Record<TemplatePrefillKind | 'none' | 'fixed', string>> = {
  none: 'Niente, lo scrivo io',
  today: 'La data di oggi',
  'email-date': "La data dell'email",
  'email-subject': "L'oggetto dell'email",
  'email-from': "Chi ha scritto l'email",
  'email-text': "Il testo dell'email",
  counter: 'Il numero progressivo',
  fixed: 'Un testo che non cambia'
}

const DATE_FORMAT_LABELS: Readonly<Record<TemplateDateFormat, string>> = {
  'dd/MM/yyyy': 'Data intera (10/12/2026)',
  dd: 'Solo il giorno (10)',
  MM: 'Solo il mese (12)',
  yy: "L'anno in breve (26)",
  yyyy: "L'anno (2026)"
}

const ALIGN_OPTIONS = [
  { value: 'left', label: 'Sinistra' },
  { value: 'center', label: 'Centro' },
  { value: 'right', label: 'Destra' }
] as const

const TYPE_OPTIONS = TEMPLATE_FIELD_TYPES.map((type) => ({
  value: type,
  label: FIELD_KINDS[type].label
}))

const PREFILL_OPTIONS = Object.entries(PREFILL_LABELS).map(([value, label]) => ({ value, label }))

const DATE_OPTIONS = TEMPLATE_DATE_FORMATS.map((format) => ({
  value: format,
  label: DATE_FORMAT_LABELS[format]
}))

function prefillFrom(value: string, current?: TemplatePrefill): TemplatePrefill | undefined {
  if (value === 'none') {
    return undefined
  }
  if (value === 'fixed') {
    return { kind: 'fixed', value: current?.kind === 'fixed' ? current.value : '' }
  }
  return { kind: value as TemplatePrefillKind }
}

type FieldPropertiesProps = {
  field: TemplateField
  dispatch: Dispatch<EditorAction>
}

export function FieldProperties({ field, dispatch }: FieldPropertiesProps): React.JSX.Element {
  const change = (changes: FieldChanges): void =>
    dispatch({ type: 'field-changed', id: field.id, changes })
  const isCheckbox = field.type === 'checkbox'
  const prefill = field.prefill

  return (
    <div
      data-testid="field-properties"
      className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pt-2 [&>*]:shrink-0"
    >
      <TextField
        key={`label-${field.id}`}
        label="Nome del campo"
        data-testid="field-label"
        maxLength={MAX_TEMPLATE_FIELD_LABEL_LENGTH}
        value={field.label}
        error={field.label.trim() === ''}
        supportingText={field.label.trim() === '' ? 'Dai un nome al campo per salvarlo' : undefined}
        onChange={(event) => change({ label: event.target.value })}
      />
      <PanelSelect
        label="Tipo"
        value={field.type}
        options={TYPE_OPTIONS}
        testId="field-type"
        onValueChange={(type) => change({ type: type as TemplateFieldType })}
      />
      {field.type === 'multiline' && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <NumberField
              key={`lines-${field.id}`}
              label="Righe"
              value={field.lines ?? 1}
              min={1}
              max={MAX_TEMPLATE_FIELD_LINES}
              testId="field-lines"
              onCommit={(lines) => change(withLines(field, Math.round(lines)))}
            />
            <NumberField
              key={`spacing-${field.id}-${field.rect.height}`}
              label="Interlinea (pt)"
              value={lineSpacingOf(field)}
              min={MIN_LINE_SPACING}
              max={MAX_LINE_SPACING}
              step={0.5}
              testId="field-line-spacing"
              onCommit={(spacing) => change(withLineSpacing(field, spacing))}
            />
          </div>
          <p className="-mt-2 px-1 text-xs text-on-surface-variant">
            Le righe tratteggiate sul riquadro mostrano dove va il testo: falle coincidere con le
            righe del modulo.
          </p>
        </>
      )}
      {field.type === 'date' && (
        <PanelSelect
          label="Cosa scrivere della data"
          value={field.dateFormat ?? 'dd/MM/yyyy'}
          options={DATE_OPTIONS}
          testId="field-date-format"
          onValueChange={(format) => change({ dateFormat: format as TemplateDateFormat })}
        />
      )}
      {!isCheckbox && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <NumberField
              key={`font-${field.id}`}
              label="Carattere (pt)"
              value={field.fontSize}
              min={MIN_TEMPLATE_FONT_SIZE}
              max={MAX_TEMPLATE_FONT_SIZE}
              step={0.5}
              testId="field-font-size"
              onCommit={(fontSize) => change({ fontSize })}
            />
            <NumberField
              key={`min-${field.id}`}
              label="Minimo (pt)"
              value={field.minFontSize}
              min={MIN_TEMPLATE_FONT_SIZE}
              max={MAX_TEMPLATE_FONT_SIZE}
              step={0.5}
              testId="field-min-font-size"
              onCommit={(minFontSize) =>
                change({ minFontSize: Math.min(minFontSize, field.fontSize) })
              }
            />
          </div>
          <p className="-mt-2 px-1 text-xs text-on-surface-variant">
            Se il testo non entra, il carattere si riduce fino al minimo. Oltre, ti avviso.
          </p>
          <SegmentedButton
            aria-label="Allineamento"
            options={ALIGN_OPTIONS}
            value={field.align}
            onValueChange={(align) => change({ align: align as TemplateAlignment })}
            className="h-10"
          />
          <PanelSelect
            label="Riempi in automatico con"
            value={prefill?.kind ?? 'none'}
            options={PREFILL_OPTIONS}
            testId="field-prefill"
            onValueChange={(value) => change({ prefill: prefillFrom(value, prefill) })}
          />
          {prefill?.kind === 'fixed' && (
            <TextField
              key={`fixed-${field.id}`}
              label="Testo da scrivere"
              data-testid="field-fixed-value"
              maxLength={MAX_TEMPLATE_FIXED_VALUE_LENGTH}
              value={prefill.value}
              onChange={(event) =>
                change({ prefill: { kind: 'fixed', value: event.target.value } })
              }
            />
          )}
        </>
      )}
      <label className="flex cursor-pointer items-center gap-3 px-1 text-sm">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[15px] font-medium">Obbligatorio</span>
          <span className="text-on-surface-variant">Non si può andare avanti se è vuoto</span>
        </span>
        <Switch
          data-testid="field-required"
          checked={field.required}
          onCheckedChange={(required) => change({ required })}
        />
      </label>
      <div className="mt-auto flex justify-end pt-2">
        <Button
          variant="text"
          className="text-error"
          data-testid="field-remove"
          onClick={() => dispatch({ type: 'field-removed', id: field.id })}
        >
          <Icon name="delete" size={20} />
          Elimina il campo
        </Button>
      </div>
    </div>
  )
}
