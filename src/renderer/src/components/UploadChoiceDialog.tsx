import { useId, useState, type Dispatch } from 'react'

import { formatLabel } from '@renderer/lib/format-choices'
import { Button } from '@renderer/components/ui/button'
import { Checkbox } from '@renderer/components/ui/checkbox'
import { Dialog, DialogContent } from '@renderer/components/ui/dialog'
import { Icon } from '@renderer/components/ui/icon'
import { RadioGroup, RadioGroupItem } from '@renderer/components/ui/radio-group'
import type { AppAction, OutputFormat, ReadyFile } from '@renderer/state/app-state'

type UploadChoice = 'folder' | 'edit'

type UploadChoiceDialogProps = {
  file: ReadyFile
  format: OutputFormat
  dispatch: Dispatch<AppAction>
  onClose: () => void
}

type ChoiceCardProps = {
  value: UploadChoice
  icon: string
  iconClassName: string
  title: string
  text: string
  recommended?: boolean
}

function ChoiceCard({
  value,
  icon,
  iconClassName,
  title,
  text,
  recommended = false
}: ChoiceCardProps): React.JSX.Element {
  return (
    <RadioGroupItem
      value={value}
      data-testid={`upload-choice-${value}`}
      className="justify-start gap-4 rounded-lg px-4 py-3.5"
    >
      <span
        className={`flex size-12 shrink-0 items-center justify-center rounded-full ${iconClassName}`}
      >
        <Icon name={icon} size={26} filled />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="text-base font-semibold text-on-surface">{title}</b>
        <small className="text-sm leading-snug text-on-surface-variant">{text}</small>
      </span>
      {recommended && (
        <span className="shrink-0 rounded-full bg-success-container px-2.5 py-0.5 text-xs font-medium text-success">
          Consigliato
        </span>
      )}
    </RadioGroupItem>
  )
}

export function UploadChoiceDialog({
  file,
  format,
  dispatch,
  onClose
}: UploadChoiceDialogProps): React.JSX.Element {
  const [choice, setChoice] = useState<UploadChoice>('folder')
  const [dontAsk, setDontAsk] = useState(false)
  const checkboxId = useId()
  const subject = file.document.subject || file.name

  function proceed(): void {
    if (dontAsk) {
      dispatch({ type: 'preferences-set', preferences: { askBeforeUpload: false } })
    }
    dispatch({ type: 'file-opened', key: file.key, next: choice })
    onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={`«${subject}»`}
        description="Come vuoi metterla su Drive?"
        icon="add_to_drive"
        className="w-[600px]"
        actions={
          <>
            <Button variant="text" size="lg" onClick={onClose}>
              Annulla
            </Button>
            <Button size="lg" data-testid="upload-choice-continue" onClick={proceed}>
              Continua
              <Icon name="arrow_forward" size={20} />
            </Button>
          </>
        }
      >
        <RadioGroup
          aria-label="Come vuoi metterla su Drive?"
          value={choice}
          onValueChange={(next) => setChoice(next as UploadChoice)}
          className="gap-3"
        >
          <ChoiceCard
            value="folder"
            icon="bolt"
            iconClassName="bg-primary-container text-on-primary-container"
            title="Così com'è"
            text={`La trasformo in ${formatLabel(format)} e poi scegli la cartella. È la scelta più veloce.`}
            recommended
          />
          <ChoiceCard
            value="edit"
            icon="edit_document"
            iconClassName="bg-tertiary-container text-on-tertiary-container"
            title="Prima modifico il testo"
            text="Togli o correggi parti dell'email, poi scegli la cartella."
          />
        </RadioGroup>
        <div className="mt-5 flex items-center gap-3">
          <Checkbox
            id={checkboxId}
            checked={dontAsk}
            onCheckedChange={(checked) => setDontAsk(checked === true)}
          />
          <label htmlFor={checkboxId} className="cursor-pointer text-[15px]">
            Non chiedermelo più: mettile sempre così come sono
          </label>
        </div>
      </DialogContent>
    </Dialog>
  )
}
