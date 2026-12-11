import type { TemplateField, TemplateValue } from '@shared/template'

import { Checkbox } from '@renderer/components/ui/checkbox'
import { TextArea } from '@renderer/components/ui/text-area'
import { TextField } from '@renderer/components/ui/text-field'
import { fillInputId } from '@renderer/lib/template-fill'
import { MAX_TEMPLATE_VALUE_LENGTH } from '@shared/limits'

export type FieldNotice = 'overflow' | 'invalid' | 'missing' | 'used'

const NOTICES: Readonly<Record<FieldNotice, string>> = {
  overflow: 'Non ci sta tutto nel modulo: accorcia il testo',
  invalid: 'Questa data non esiste',
  missing: 'Questo campo è obbligatorio',
  used: 'Questo numero è già stato usato su questo computer'
}

type FillFieldProps = {
  field: TemplateField
  value: TemplateValue | undefined
  notice: FieldNotice | null
  hint?: string
  onChange: (value: TemplateValue) => void
}

function FieldInput({ field, value, notice, hint, onChange }: FillFieldProps): React.JSX.Element {
  const label = field.required ? `${field.label} *` : field.label
  const text = typeof value === 'string' ? value : ''
  const common = {
    id: fillInputId(field),
    label,
    value: text,
    error: notice !== null,
    supportingText: notice ? NOTICES[notice] : hint,
    maxLength: MAX_TEMPLATE_VALUE_LENGTH,
    'data-testid': `fill-field-${field.id}`
  }

  if (field.type === 'checkbox') {
    return (
      <label className="flex cursor-pointer items-center gap-3 px-1 text-[15px]">
        <Checkbox
          id={fillInputId(field)}
          data-testid={`fill-field-${field.id}`}
          checked={value === true}
          onCheckedChange={(checked) => onChange(checked === true)}
        />
        <span className={notice ? 'text-error' : undefined}>{label}</span>
      </label>
    )
  }
  if (field.type === 'multiline') {
    return (
      <TextArea
        {...common}
        rows={Math.min(field.lines ?? 3, 8)}
        onChange={(event) => onChange(event.target.value)}
      />
    )
  }
  return (
    <TextField
      {...common}
      type={field.type === 'date' ? 'date' : 'text'}
      inputMode={field.type === 'number' ? 'numeric' : undefined}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

export function FillField(props: FillFieldProps): React.JSX.Element {
  const { field, notice } = props
  if (field.type !== 'checkbox') {
    return <FieldInput {...props} />
  }
  return (
    <div className="flex flex-col gap-1">
      <FieldInput {...props} />
      {notice && (
        <p data-testid={`fill-${notice}-${field.id}`} className="px-4 text-xs text-error">
          {NOTICES[notice]}
        </p>
      )}
    </div>
  )
}
