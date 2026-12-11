import type { TemplateField, TemplateValue } from '@shared/template'

import { Icon } from '@renderer/components/ui/icon'
import { type FieldNotice, partLength } from '@renderer/lib/field-text'
import { fillInputId } from '@renderer/lib/template-fill'
import { cn } from '@renderer/lib/utils'
import { MAX_TEMPLATE_VALUE_LENGTH } from '@shared/limits'

const HORIZONTAL_PADDING = 2
const BASELINE_SHIFT = 0.6

type FieldBoxProps = {
  field: TemplateField
  value: TemplateValue | undefined
  scale: number
  current: boolean
  notice: FieldNotice | null
  helpId: string
  onFocus: () => void
  onChange: (value: TemplateValue) => void
  onKeyDown: (event: React.KeyboardEvent) => void
}

function isFilled(value: TemplateValue | undefined): boolean {
  return typeof value === 'string' ? value.trim() !== '' : value === true
}

function textStyle(field: TemplateField, scale: number): React.CSSProperties {
  const size = field.fontSize * scale
  const base: React.CSSProperties = {
    fontSize: size,
    paddingInline: HORIZONTAL_PADDING * scale,
    textAlign: field.align
  }
  if (field.type !== 'multiline') {
    return base
  }
  const lineHeight = (field.rect.height / (field.lines ?? 1)) * scale
  return {
    ...base,
    lineHeight: `${lineHeight}px`,
    paddingTop: Math.max(0, lineHeight / 2 - BASELINE_SHIFT * size)
  }
}

export function FieldBox({
  field,
  value,
  scale,
  current,
  notice,
  helpId,
  onFocus,
  onChange,
  onKeyDown
}: FieldBoxProps): React.JSX.Element {
  const text = typeof value === 'string' ? value : ''
  const length = partLength(field)
  const common = {
    id: fillInputId(field),
    'data-testid': `fill-field-${field.id}`,
    'aria-label': field.required ? `${field.label} *` : field.label,
    'aria-describedby': current ? helpId : undefined,
    'aria-invalid': notice !== null && notice !== 'used' ? true : undefined,
    spellCheck: false,
    onFocus,
    onKeyDown,
    className: cn(
      'size-full resize-none overflow-hidden bg-transparent font-[Helvetica,Arial,sans-serif] text-transparent caret-transparent outline-none',
      current && 'text-black caret-black'
    ),
    style: textStyle(field, scale)
  }

  return (
    <div
      data-testid={`fill-spot-${field.id}`}
      data-selected={current || undefined}
      data-notice={notice ?? undefined}
      className={cn(
        'absolute scroll-mb-48 rounded-[3px] border-[1.5px] border-primary bg-primary/15 transition-[background-color,box-shadow] hover:bg-primary/25',
        isFilled(value) && 'border-dashed bg-transparent',
        notice && notice !== 'used' && 'border-solid border-error bg-error/15',
        current &&
          'z-10 border-2 border-solid bg-primary/5 shadow-[0_0_0_4px_color-mix(in_srgb,var(--primary)_40%,transparent)] hover:bg-primary/5'
      )}
      style={{
        left: field.rect.x * scale,
        top: field.rect.y * scale,
        width: field.rect.width * scale,
        height: field.rect.height * scale
      }}
    >
      {current && (
        <span className="pointer-events-none absolute bottom-full -left-0.5 mb-0.5 rounded-t-[4px] rounded-br-[4px] bg-primary px-1.5 py-px text-[11px] font-semibold whitespace-nowrap text-on-primary">
          {field.required ? `${field.label} *` : field.label}
        </span>
      )}
      {field.type === 'checkbox' ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={value === true}
          {...common}
          className={cn(common.className, 'flex cursor-pointer items-center justify-center')}
          onClick={() => onChange(value !== true)}
        >
          {current && value === true && (
            <Icon name="close" size={Math.max(12, field.rect.height * scale)} />
          )}
        </button>
      ) : field.type === 'multiline' ? (
        <textarea
          {...common}
          value={text}
          maxLength={MAX_TEMPLATE_VALUE_LENGTH}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          {...common}
          type={field.type === 'date' && length === undefined ? 'date' : 'text'}
          inputMode={field.type === 'number' || length !== undefined ? 'numeric' : undefined}
          value={text}
          maxLength={length ?? MAX_TEMPLATE_VALUE_LENGTH}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  )
}
