import { useState, type Dispatch } from 'react'

import type {
  TemplateDefinition,
  TemplateField,
  TemplateSummary,
  TemplateValue
} from '@shared/template'

import {
  SourceSelectionPane,
  type SourceBody
} from '@renderer/apps/templates/components/fill/SourceSelectionPane'
import { PaneDivider } from '@renderer/apps/templates/components/fill/PaneDivider'
import type { FieldNotice } from '@renderer/lib/field-text'
import { FormCanvas } from '@renderer/apps/templates/components/fill/FormCanvas'
import { TemplatePicker } from '@renderer/apps/templates/components/fill/TemplatePicker'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { CircularProgress } from '@renderer/components/ui/circular-progress'
import { Icon } from '@renderer/components/ui/icon'
import { Tooltip } from '@renderer/components/ui/tooltip'
import {
  useFilledPreview,
  type FilledPreview
} from '@renderer/apps/templates/hooks/use-filled-preview'
import {
  useTemplateDefinition,
  type TemplateDefinitionLoad
} from '@renderer/apps/templates/hooks/use-template-definition'
import {
  useDriveDocument,
  type DriveDocumentLoad
} from '@renderer/apps/templates/hooks/use-drive-document'
import { useStartFill, type FillStart } from '@renderer/apps/templates/hooks/use-start-fill'
import { documentMessage } from '@renderer/lib/drive-messages'
import { sourceSubtitle, sourceTitle } from '@renderer/lib/drive-source'
import { useTemplates } from '@renderer/apps/templates/hooks/use-templates'
import { filledShare, formOrder, missingRequired } from '@renderer/lib/template-fill'
import { TopAppBar } from '@renderer/shell/TopAppBar'
import {
  formFillKey,
  type AppAction,
  type AppState,
  type DriveFileRef,
  type FillDraft,
  type FormFill
} from '@renderer/state/app-state'

const TITLE = 'Compila il modulo'
const BLANK_START: FillStart = { document: null }
const NO_SOURCE: SourceLoad = { status: 'none' }
const noRetry = (): undefined => undefined
const NEXT_BUTTON_ID = 'fill-next-button'

type FillScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

type SourceLoad = DriveDocumentLoad | { readonly status: 'none' }

type FillViewProps = {
  target: FormFill
  fill: FillDraft | undefined
  defaultId: string | null
  savedWidth: number | null
  dispatch: Dispatch<AppAction>
}

type SourceView = {
  readonly title: string
  readonly subtitle: string
  readonly body: SourceBody
}

type FormProps = {
  fillKey: string
  source: SourceView | null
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
  fillKey,
  source,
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
    dispatch({ type: 'fill-value-changed', key: fillKey, fieldId: field.id, value })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex min-h-0 flex-1">
        {source && (
          <>
            <SourceSelectionPane
              title={source.title}
              subtitle={source.subtitle}
              body={source.body}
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
          </>
        )}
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

function LoadingStatus({ text }: { text: string }): React.JSX.Element {
  return (
    <p role="status" className="py-16 text-center text-sm text-on-surface-variant">
      {text}
    </p>
  )
}

type FillStatusProps = {
  templates: ReadonlyArray<TemplateSummary> | null
  templateId: string
  load: TemplateDefinitionLoad
  document: SourceLoad
  picking: boolean
  onPick: (id: string) => void
  onStartPicking: () => void
  onCancelPicking: () => void
  onRetryDocument: () => void
}

function FillStatus(props: FillStatusProps): React.JSX.Element {
  const { templates, templateId, load, document, picking } = props
  if (templates && templates.length > 0 && picking) {
    return (
      <TemplatePicker
        templates={templates}
        currentId={templateId}
        onPick={props.onPick}
        onCancel={props.onCancelPicking}
      />
    )
  }
  if (document.status === 'failed') {
    return (
      <Banner
        data-testid="fill-document-error"
        actionLabel="Riprova"
        onAction={props.onRetryDocument}
      >
        {documentMessage(document.reason)}
      </Banner>
    )
  }
  if (load.status === 'failed') {
    return (
      <Banner
        data-testid="fill-template-error"
        actionLabel={templates && templates.length > 1 ? 'Scegli un altro modello' : undefined}
        onAction={props.onStartPicking}
      >
        Non riesco ad aprire il modello. Riprova tra poco.
      </Banner>
    )
  }
  return <LoadingStatus text="Sto preparando il modulo…" />
}

function fillStart(document: SourceLoad): FillStart | null {
  if (document.status === 'none') {
    return BLANK_START
  }
  return document.status === 'ready' ? { document: document.source } : null
}

function sourceView(document: SourceLoad): SourceView | null {
  return document.status === 'ready'
    ? {
        title: sourceTitle(document.document),
        subtitle: sourceSubtitle(document.document),
        body: document.body
      }
    : null
}

function FillView({
  target,
  fill,
  defaultId,
  savedWidth,
  document,
  onRetryDocument,
  dispatch
}: FillViewProps & {
  document: SourceLoad
  onRetryDocument: () => void
}): React.JSX.Element {
  const { templates } = useTemplates()
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const fillKey = formFillKey(target)
  const templateId = pickedId ?? fill?.templateId ?? target.templateId
  const load = useTemplateDefinition(templateId)
  const template = load.status === 'ready' ? load.template : null
  const start = fillStart(document)
  useStartFill(fillKey, start, fill, template, dispatch)
  const source = sourceView(document)
  const sourceReady = start !== null
  const ready = !picking && template && fill?.templateId === template.id ? fill : null
  const order = template ? formOrder(template.fields) : []
  const missing = ready ? missingRequired(order, ready.values) : []
  const [currentId, setCurrentId] = useState<string | null>(null)
  const [opened, setOpened] = useState(false)
  if (ready && sourceReady && !opened && order.length > 0) {
    setOpened(true)
    setCurrentId(order[0].id)
  }

  function next(): void {
    if (missing.length === 0) {
      dispatch({ type: 'drive-fill-step-set', step: 'folder' })
    }
  }

  function pick(id: string): void {
    setPickedId(id)
    setPicking(false)
    setOpened(false)
  }

  return (
    <>
      <TopAppBar
        title={TITLE}
        actions={
          ready &&
          sourceReady && (
            <NextButton
              progress={filledShare(order, ready.values)}
              missing={missing}
              onClick={next}
            />
          )
        }
      />
      <main className="flex min-h-0 flex-1 flex-col px-7 pt-4 pb-4">
        {template && ready && sourceReady ? (
          <FillForm
            fillKey={fillKey}
            source={source}
            template={template}
            fill={ready}
            isDefault={template.id === defaultId}
            currentId={currentId}
            savedWidth={savedWidth}
            onCurrentChange={setCurrentId}
            onDone={() => window.document.getElementById(NEXT_BUTTON_ID)?.focus()}
            onChangeTemplate={templates && templates.length > 1 ? () => setPicking(true) : null}
            dispatch={dispatch}
          />
        ) : (
          <FillStatus
            templates={templates}
            templateId={templateId}
            load={load}
            document={document}
            picking={picking}
            onPick={pick}
            onStartPicking={() => setPicking(true)}
            onCancelPicking={() => setPicking(false)}
            onRetryDocument={onRetryDocument}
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

function DriveSourceFillView({
  source,
  ...props
}: FillViewProps & { source: DriveFileRef }): React.JSX.Element {
  const [attempt, setAttempt] = useState(0)
  const document = useDriveDocument(source.fileId, attempt)
  return (
    <FillView
      {...props}
      document={document}
      onRetryDocument={() => setAttempt((value) => value + 1)}
    />
  )
}

export function FillScreen({ state, dispatch }: FillScreenProps): React.JSX.Element {
  const target = state.templates.formFill
  if (!target) {
    return <></>
  }
  const props: FillViewProps = {
    target,
    fill: state.shared.fills[formFillKey(target)],
    defaultId: state.shared.preferences.defaultTemplateId,
    savedWidth: state.shared.preferences.fillEmailWidth,
    dispatch
  }
  return target.source ? (
    <DriveSourceFillView key={formFillKey(target)} source={target.source} {...props} />
  ) : (
    <FillView key={formFillKey(target)} {...props} document={NO_SOURCE} onRetryDocument={noRetry} />
  )
}
