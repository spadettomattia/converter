import type { Dispatch } from 'react'

import { MAX_TEMPLATE_PATTERN_LENGTH } from '@shared/limits'
import { formatNumber } from '@shared/numbering'
import type { TemplateDefinition, TemplateNumbering } from '@shared/template'

import { PanelSelect } from '@renderer/apps/templates/components/PanelSelect'
import { SegmentedButton } from '@renderer/components/ui/segmented-button'
import { Switch } from '@renderer/components/ui/switch'
import { TextField } from '@renderer/components/ui/text-field'
import { numberingPattern, readNumbering } from '@renderer/lib/file-name-parts'
import type { EditorAction } from '@renderer/lib/template-editor'
import { SUITE_NAME } from '@renderer/shell/brand'

const DEFAULT_STYLE = { digits: 3, withYear: true }
const EXAMPLE_NUMBER = 7
const NUMBER_LABEL = /^\s*(n[°º.]?|num|numero)\b/i
const DIGIT_OPTIONS = [1, 2, 3, 4].map((digits) => ({
  value: String(digits),
  label: String(EXAMPLE_NUMBER).padStart(digits, '0')
}))

type NumberingSettingsProps = {
  template: TemplateDefinition
  invalid: boolean
  dispatch: Dispatch<EditorAction>
}

function SwitchRow({
  title,
  description,
  testId,
  checked,
  onCheckedChange
}: {
  title: string
  description?: string
  testId: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}): React.JSX.Element {
  return (
    <label className="flex cursor-pointer items-center gap-3 px-1 text-sm">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[15px] font-medium">{title}</span>
        {description && <span className="text-on-surface-variant">{description}</span>}
      </span>
      <Switch data-testid={testId} checked={checked} onCheckedChange={onCheckedChange} />
    </label>
  )
}

export function NumberingSettings({
  template,
  invalid,
  dispatch
}: NumberingSettingsProps): React.JSX.Element {
  const numbering = template.numbering
  const fields = template.fields.filter((field) => field.type !== 'checkbox')
  const change = (next: TemplateNumbering | undefined): void =>
    dispatch({ type: 'template-changed', changes: { numbering: next } })
  const start = (): void => {
    const field = fields.find((candidate) => NUMBER_LABEL.test(candidate.label)) ?? fields[0]
    if (field) {
      change({ fieldId: field.id, pattern: numberingPattern(DEFAULT_STYLE), resetYearly: true })
    }
  }
  const style = numbering && readNumbering(numbering.pattern)
  const example =
    numbering && formatNumber(numbering.pattern, EXAMPLE_NUMBER, new Date().getFullYear())

  return (
    <div className="flex flex-col gap-4">
      <SwitchRow
        title="Numera i moduli"
        description={
          fields.length === 0
            ? 'Aggiungi prima un campo dove scrivere il numero'
            : `${SUITE_NAME} propone il numero dopo, e lo segna quando il modulo è su Drive`
        }
        testId="template-numbering-on"
        checked={numbering !== undefined}
        onCheckedChange={(on) => (on ? start() : change(undefined))}
      />
      {numbering && (
        <>
          <PanelSelect
            label="Scrivilo nel campo"
            value={numbering.fieldId}
            options={fields.map((field) => ({ value: field.id, label: field.label }))}
            testId="template-numbering"
            onValueChange={(fieldId) => change({ ...numbering, fieldId })}
          />
          {style ? (
            <>
              <div className="flex flex-col gap-1.5">
                <span className="px-1 text-xs text-on-surface-variant">Cifre</span>
                <SegmentedButton
                  aria-label="Cifre del numero"
                  options={DIGIT_OPTIONS}
                  value={String(style.digits)}
                  onValueChange={(digits) =>
                    change({
                      ...numbering,
                      pattern: numberingPattern({ ...style, digits: Number(digits) })
                    })
                  }
                  className="h-10"
                />
              </div>
              <SwitchRow
                title="Aggiungi l'anno"
                description={`Per esempio ${EXAMPLE_NUMBER}/${new Date().getFullYear()}`}
                testId="template-numbering-year"
                checked={style.withYear}
                onCheckedChange={(withYear) =>
                  change({ ...numbering, pattern: numberingPattern({ ...style, withYear }) })
                }
              />
            </>
          ) : (
            <TextField
              label="Come scrivere il numero"
              data-testid="template-numbering-pattern"
              maxLength={MAX_TEMPLATE_PATTERN_LENGTH}
              value={numbering.pattern}
              error={invalid}
              supportingText="{n} è il numero, {n:3} lo scrive con tre cifre, {yyyy} è l'anno"
              onChange={(event) => change({ ...numbering, pattern: event.target.value })}
            />
          )}
          <SwitchRow
            title="Riparti da 1 ogni anno"
            testId="template-numbering-yearly"
            checked={numbering.resetYearly}
            onCheckedChange={(resetYearly) => change({ ...numbering, resetYearly })}
          />
          <p
            data-testid="template-numbering-example"
            className="px-1 text-sm text-on-surface-variant"
          >
            Il prossimo modulo avrà un numero come <b className="text-on-surface">{example}</b>
          </p>
        </>
      )}
    </div>
  )
}
