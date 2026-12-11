import { useState, type Dispatch } from 'react'

import type {
  TemplateDefinition,
  TemplateField,
  TemplateSummary,
  TemplateValue
} from '@shared/template'

import { EmailSelectionPane } from '@renderer/components/fill/EmailSelectionPane'
import { PaneDivider } from '@renderer/components/fill/PaneDivider'
import type { FieldNotice } from '@renderer/lib/field-text'
import { FormCanvas } from '@renderer/components/fill/FormCanvas'
import { TemplatePicker } from '@renderer/components/fill/TemplatePicker'
import { StepHeader } from '@renderer/components/StepHeader'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { CircularProgress } from '@renderer/components/ui/circular-progress'
import { Icon } from '@renderer/components/ui/icon'
import { Tooltip } from '@renderer/components/ui/tooltip'
import { useFilledPreview, type FilledPreview } from '@renderer/hooks/use-filled-preview'
import {
  useTemplateDefinition,
  type TemplateDefinitionLoad
} from '@renderer/hooks/use-template-definition'
import { useStartFill } from '@renderer/hooks/use-start-fill'
import { useTemplates } from '@renderer/hooks/use-templates'
import {
  chooseTemplateId,
  filledShare,
  formOrder,
  missingRequired
} from '@renderer/lib/template-fill'
import {
  selectedReadyFile,
  type AppAction,
  type AppState,
  type FillDraft,
  type ReadyFile
} from '@renderer/state/app-state'

const TITLE = 'Compila il modulo'
const DESCRIPTION = 'Clicca un riquadro sul modulo, oppure vai avanti un campo alla volta.'
const NEXT_BUTTON_ID = 'fill-next-button'

type FillScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

type FileFillProps = {
  file: ReadyFile
  fill: FillDraft | undefined
  defaultId: string | null
  savedWidth: number | null
  dispatch: Dispatch<AppAction>
  onBack: () => void
}

type FormProps = {
  file: ReadyFile
  template: TemplateDefinition
  fill: FillDraft
  isDefault: boolean
  currentId: string | null
  savedWidth: number | null
  onCurrentChange: (id: string | null) => void
  onChangeTemplate: (() => void) | null
  onDone: () => void
  dispatch: Dispatch<AppAction>
}

function isUsedNumber(field: TemplateField, fill: FillDraft): boolean {
  const value = fill.values[field.id]
  return (
    fill.number?.fieldId === field.id &&
    typeof value === 'string' &&
    fill.number.used.includes(value.trim())
  )
}

function hintFor(field: TemplateField, fill: FillDraft): string | undefined {
  return fill.number?.fieldId === field.id && fill.values[field.id] === fill.number.proposed
    ? 'Numero proposto: puoi cambiarlo'
    : undefined
}

function noticeFor(
  field: TemplateField,
  fill: FillDraft,
  preview: FilledPreview
): FieldNotice | null {
  if (isUsedNumber(field, fill)) {
    return 'used'
  }
  if (preview.status !== 'ready') {
    return null
  }
  if (preview.invalidFieldIds.includes(field.id)) {
    return 'invalid'
  }
  return preview.overflowFieldIds.includes(field.id) ? 'overflow' : null
}

function TemplateChip({
  name,
  isDefault,
  onChange
}: {
  name: string
  isDefault: boolean
  onChange: (() => void) | null
}): React.JSX.Element {
  return (
    <div data-testid="fill-template-card" className="flex min-w-0 items-center gap-2">
      <Icon name="assignment" size={22} filled className="text-primary" />
      <span className="min-w-0">
        <b className="block truncate text-[15px] font-semibold">{name}</b>
        <span className="block text-xs text-on-surface-variant">
          {isDefault ? 'Modello predefinito' : 'Modello scelto'}
        </span>
      </span>
      {onChange && (
        <Button variant="text" size="sm" data-testid="fill-change-template" onClick={onChange}>
          Cambia
        </Button>
      )}
    </div>
  )
}

function FillForm({
  file,
  template,
  fill,
  isDefault,
  currentId,
  savedWidth,
  onCurrentChange,
  onChangeTemplate,
  onDone,
  dispatch
}: FormProps): React.JSX.Element {
  const order = formOrder(template.fields)
  const current = order.find((field) => field.id === currentId)
  const preview = useFilledPreview(
    template.id,
    fill.values,
    current && current.type !== 'checkbox' ? current.id : null
  )

  const [draftWidth, setDraftWidth] = useState<number | null>(null)
  const emailWidth = draftWidth ?? savedWidth

  function change(field: TemplateField, value: TemplateValue): void {
    dispatch({ type: 'fill-value-changed', key: file.key, fieldId: field.id, value })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex min-h-0 flex-1">
        <EmailSelectionPane
          file={file}
          fields={order}
          values={fill.values}
          currentId={currentId}
          width={emailWidth}
          onInsert={change}
        />
        <PaneDivider
          onResize={setDraftWidth}
          onCommit={(width) => {
            setDraftWidth(null)
            dispatch({ type: 'preferences-set', preferences: { fillEmailWidth: width } })
          }}
        />
        <FormCanvas
          template={template}
          fill={fill}
          preview={preview}
          order={order}
          currentId={currentId}
          noticeOf={(field) => noticeFor(field, fill, preview)}
          hintOf={(field) => hintFor(field, fill)}
          toolbar={
            <TemplateChip name={template.name} isDefault={isDefault} onChange={onChangeTemplate} />
          }
          onCurrentChange={onCurrentChange}
          onChange={change}
          onDone={onDone}
        />
      </div>
    </div>
  )
}

function NoTemplates({ onOpenTemplates }: { onOpenTemplates: () => void }): React.JSX.Element {
  return (
    <section
      data-testid="fill-no-templates"
      className="mx-auto flex max-w-[480px] flex-col items-center gap-3 py-16 text-center"
    >
      <Icon name="assignment" size={40} className="text-on-surface-variant" />
      <h2 className="text-lg font-semibold text-on-surface">Non c&apos;è ancora un modello</h2>
      <p className="text-sm text-on-surface-variant">
        Crea un modello da un PDF nella sezione Modelli, poi torna qui a compilarlo.
      </p>
      <Button variant="tonal" onClick={onOpenTemplates}>
        Vai ai modelli
      </Button>
    </section>
  )
}

function LoadingStatus({ text }: { text: string }): React.JSX.Element {
  return (
    <p role="status" className="py-16 text-center text-sm text-on-surface-variant">
      {text}
    </p>
  )
}

type FillStatusProps = {
  templates: ReadonlyArray<TemplateSummary> | null
  templatesFailed: boolean
  templateId: string | null
  load: TemplateDefinitionLoad
  picking: boolean
  onPick: (id: string) => void
  onStartPicking: () => void
  onCancelPicking: (() => void) | null
  onOpenTemplates: () => void
}

function FillStatus(props: FillStatusProps): React.JSX.Element {
  const { templates, templateId, load, picking } = props
  if (templates && templates.length > 0 && (picking || templateId === null)) {
    return (
      <TemplatePicker
        templates={templates}
        currentId={templateId}
        onPick={props.onPick}
        onCancel={props.onCancelPicking ?? undefined}
      />
    )
  }
  if (templateId === null && templates) {
    return <NoTemplates onOpenTemplates={props.onOpenTemplates} />
  }
  if (load.status === 'failed' || (templateId === null && props.templatesFailed)) {
    return (
      <Banner
        data-testid="fill-template-error"
        actionLabel={templates && templates.length > 0 ? 'Scegli un altro modello' : undefined}
        onAction={props.onStartPicking}
      >
        Non riesco ad aprire il modello. Riprova tra poco.
      </Banner>
    )
  }
  return <LoadingStatus text="Sto preparando il modulo…" />
}

function FileFill({
  file,
  fill,
  defaultId,
  savedWidth,
  dispatch,
  onBack
}: FileFillProps): React.JSX.Element {
  const { templates, failed } = useTemplates()
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const templateId =
    pickedId ?? fill?.templateId ?? (templates ? chooseTemplateId(templates, defaultId) : null)
  const load = useTemplateDefinition(templateId)
  const template = load.status === 'ready' ? load.template : null
  useStartFill(file, fill, template, dispatch)
  const ready = !picking && template && fill?.templateId === template.id ? fill : null
  const order = template ? formOrder(template.fields) : []
  const missing = ready ? missingRequired(order, ready.values) : []
  const [currentId, setCurrentId] = useState<string | null>(null)
  const [opened, setOpened] = useState(false)
  if (ready && !opened && order.length > 0) {
    setOpened(true)
    setCurrentId(order[0].id)
  }

  function next(): void {
    if (missing.length === 0) {
      dispatch({ type: 'email-step-set', step: 'folder' })
    }
  }

  function pick(id: string): void {
    setPickedId(id)
    setPicking(false)
    setOpened(false)
  }

  return (
    <>
      <StepHeader
        title={TITLE}
        description={DESCRIPTION}
        action={
          ready && (
            <NextButton
              progress={filledShare(order, ready.values)}
              missing={missing}
              onClick={next}
            />
          )
        }
        onBackToList={onBack}
      />
      <main className="flex min-h-0 flex-1 flex-col px-7 pt-4 pb-4">
        {template && ready ? (
          <FillForm
            file={file}
            template={template}
            fill={ready}
            isDefault={template.id === defaultId}
            currentId={currentId}
            savedWidth={savedWidth}
            onCurrentChange={setCurrentId}
            onDone={() => document.getElementById(NEXT_BUTTON_ID)?.focus()}
            onChangeTemplate={templates && templates.length > 1 ? () => setPicking(true) : null}
            dispatch={dispatch}
          />
        ) : (
          <FillStatus
            templates={templates}
            templatesFailed={failed}
            templateId={templateId}
            load={load}
            picking={picking}
            onPick={pick}
            onStartPicking={() => setPicking(true)}
            onCancelPicking={picking && fill ? () => setPicking(false) : null}
            onOpenTemplates={() => dispatch({ type: 'view-set', view: 'templates' })}
          />
        )}
      </main>
    </>
  )
}

function NextButton({
  progress,
  missing,
  onClick
}: {
  progress: { filled: number; total: number }
  missing: ReadonlyArray<TemplateField>
  onClick: () => void
}): React.JSX.Element {
  const label = `${progress.filled} di ${progress.total} campi compilati`
  const blocked = missing.length > 0
  const button = (
    <Button
      size="lg"
      id={NEXT_BUTTON_ID}
      data-testid="fill-next"
      disabled={blocked}
      onClick={onClick}
    >
      <CircularProgress
        value={progress.total === 0 ? 1 : progress.filled / progress.total}
        label={label}
      />
      Avanti: scegli la cartella
      <Icon name="arrow_forward" size={22} />
    </Button>
  )
  if (!blocked) {
    return button
  }
  return (
    <Tooltip content={`Compila prima: ${missing.map((field) => field.label).join(', ')}`}>
      <span tabIndex={0} data-testid="fill-next-blocked" className="rounded-full outline-none">
        {button}
      </span>
    </Tooltip>
  )
}

export function FillScreen({ state, dispatch }: FillScreenProps): React.JSX.Element {
  const file = selectedReadyFile(state)
  const back = (): void => dispatch({ type: 'email-step-set', step: 'choose' })

  if (!file) {
    return <StepHeader title={TITLE} description={DESCRIPTION} onBackToList={back} />
  }
  return (
    <FileFill
      key={file.key}
      file={file}
      fill={state.fills[file.key]}
      defaultId={state.preferences.defaultTemplateId}
      savedWidth={state.preferences.fillEmailWidth}
      dispatch={dispatch}
      onBack={back}
    />
  )
}
