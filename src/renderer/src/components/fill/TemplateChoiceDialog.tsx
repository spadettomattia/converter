import { useState } from 'react'

import type { TemplateSummary } from '@shared/template'

import { Button } from '@renderer/components/ui/button'
import { Dialog, DialogContent } from '@renderer/components/ui/dialog'
import { Icon } from '@renderer/components/ui/icon'
import { RadioGroup, RadioGroupItem } from '@renderer/components/ui/radio-group'
import { chooseTemplateId } from '@renderer/lib/template-fill'

type TemplateChoiceDialogProps = {
  documentName: string
  templates: ReadonlyArray<TemplateSummary>
  defaultId: string | null
  onChoose: (templateId: string) => void
  onOpenTemplates: () => void
  onClose: () => void
}

function fieldCount(count: number): string {
  return count === 1 ? '1 campo' : `${count} campi`
}

function TemplateOption({
  template,
  isDefault
}: {
  template: TemplateSummary
  isDefault: boolean
}): React.JSX.Element {
  return (
    <RadioGroupItem
      value={template.id}
      data-testid={`template-choice-${template.id}`}
      className="justify-start gap-4 rounded-lg px-4 py-3.5"
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
        <Icon name="assignment" size={26} filled />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="truncate text-base font-semibold text-on-surface">{template.name}</b>
        <small className="text-sm text-on-surface-variant">{fieldCount(template.fieldCount)}</small>
      </span>
      {isDefault && (
        <span className="shrink-0 rounded-full bg-secondary-container px-2.5 py-0.5 text-xs font-medium text-on-secondary-container">
          Predefinito
        </span>
      )}
    </RadioGroupItem>
  )
}

export function TemplateChoiceDialog({
  documentName,
  templates,
  defaultId,
  onChoose,
  onOpenTemplates,
  onClose
}: TemplateChoiceDialogProps): React.JSX.Element {
  const [picked, setPicked] = useState<string | null>(null)
  const choice = picked ?? chooseTemplateId(templates, defaultId) ?? templates[0]?.id ?? null
  const empty = templates.length === 0

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={`«${documentName}»`}
        description={
          empty ? 'Non c’è ancora un modello da compilare.' : 'Quale modulo vuoi compilare?'
        }
        icon="assignment"
        className="w-[600px]"
        data-testid="template-choice-dialog"
        actions={
          <>
            <Button variant="text" size="lg" onClick={onClose}>
              Annulla
            </Button>
            {empty ? (
              <Button
                size="lg"
                data-testid="template-choice-open-templates"
                onClick={onOpenTemplates}
              >
                Vai ai modelli
                <Icon name="arrow_forward" size={20} />
              </Button>
            ) : (
              <Button
                size="lg"
                data-testid="template-choice-continue"
                disabled={choice === null}
                onClick={() => choice && onChoose(choice)}
              >
                Continua
                <Icon name="arrow_forward" size={20} />
              </Button>
            )}
          </>
        }
      >
        {empty ? (
          <p className="text-base text-on-surface-variant">
            Crea un modello da un PDF nella sezione Modelli, poi torna qui a compilarlo.
          </p>
        ) : (
          <RadioGroup
            aria-label="Quale modulo vuoi compilare?"
            value={choice ?? undefined}
            onValueChange={setPicked}
            className="max-h-[420px] gap-3 overflow-y-auto"
          >
            {templates.map((template) => (
              <TemplateOption
                key={template.id}
                template={template}
                isDefault={template.id === defaultId}
              />
            ))}
          </RadioGroup>
        )}
      </DialogContent>
    </Dialog>
  )
}
