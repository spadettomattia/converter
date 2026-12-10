import { useEffect, useReducer, useState, type Dispatch } from 'react'

import type { TemplateDefinition } from '@shared/template'

import { StepHeader } from '@renderer/components/StepHeader'
import { FieldProperties } from '@renderer/components/templates/FieldProperties'
import { TemplatePages } from '@renderer/components/templates/TemplatePages'
import { TemplatePreviewDialog } from '@renderer/components/templates/TemplatePreviewDialog'
import { TemplateSettings } from '@renderer/components/templates/TemplateSettings'
import { ToolRail } from '@renderer/components/templates/ToolRail'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { SegmentedButton } from '@renderer/components/ui/segmented-button'
import { useTemplateAutosave } from '@renderer/hooks/use-template-autosave'
import { GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'
import { loadPdf, type PDFDocumentProxy } from '@renderer/lib/pdf-render'
import {
  createEditorState,
  type EditorAction,
  editorReducer,
  hasProblems,
  templateProblems
} from '@renderer/lib/template-editor'
import type { AppAction, AppState } from '@renderer/state/app-state'

type TemplateEditorScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

type Loaded =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | { readonly status: 'ready'; readonly template: TemplateDefinition; readonly pdf: Uint8Array }

const PANEL_OPTIONS = [
  { value: 'field', label: 'Campo' },
  { value: 'template', label: 'Modello' }
] as const

const NUDGE_STEP = 1
const NUDGE_STEP_LARGE = 10
const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1]
}

const OWN_KEYS_SELECTOR =
  'input,textarea,select,button,[contenteditable="true"],[role="combobox"],[role="listbox"],[role="radiogroup"],[role="radio"],[role="switch"],[role="slider"],[role="menu"],[role="dialog"],[role="alertdialog"]'

function handlesOwnKeys(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement) || target.closest('[data-template-field]')) {
    return false
  }
  return target.closest(OWN_KEYS_SELECTOR) !== null
}

function shortcutAction(event: KeyboardEvent, hasSelection: boolean): EditorAction | null {
  const key = event.key.toLowerCase()
  if (event.ctrlKey || event.metaKey) {
    if (key === 'z') {
      return { type: event.shiftKey ? 'redo' : 'undo' }
    }
    return key === 'y' ? { type: 'redo' } : null
  }
  if (event.key === 'Escape') {
    return { type: 'field-selected', id: null }
  }
  const arrow = ARROWS[event.key]
  if (arrow && hasSelection) {
    const step = event.shiftKey ? NUDGE_STEP_LARGE : NUDGE_STEP
    return { type: 'selection-nudged', dx: arrow[0] * step, dy: arrow[1] * step }
  }
  return null
}

type PdfDocumentState = {
  readonly pdf: PDFDocumentProxy | null
  readonly failed: boolean
}

function usePdfDocument(data: Uint8Array): PdfDocumentState {
  const [loaded, setLoaded] = useState<PdfDocumentState>({ pdf: null, failed: false })
  useEffect(() => {
    let cancelled = false
    const load = loadPdf(data)
    void load.document
      .then((pdf) => {
        if (!cancelled) {
          setLoaded({ pdf, failed: false })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoaded({ pdf: null, failed: true })
        }
      })
    return () => {
      cancelled = true
      load.destroy()
    }
  }, [data])
  return loaded
}

type TemplateEditorProps = {
  initial: TemplateDefinition
  pdfData: Uint8Array
  appState: AppState
  appDispatch: Dispatch<AppAction>
}

function TemplateEditor({
  initial,
  pdfData,
  appState,
  appDispatch
}: TemplateEditorProps): React.JSX.Element {
  const [state, dispatch] = useReducer(editorReducer, initial, createEditorState)
  const [panel, setPanel] = useState<'field' | 'template'>('field')
  const [previewing, setPreviewing] = useState(false)
  const { pdf, failed: pdfFailed } = usePdfDocument(pdfData)
  const problems = templateProblems(state.template)
  const invalid = hasProblems(problems)
  const autosave = useTemplateAutosave(state.template, !invalid)
  const selected = state.template.fields.find((field) => field.id === state.selectedId)
  const isDefault = appState.preferences.defaultTemplateId === state.template.id

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || handlesOwnKeys(event.target)) {
        return
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && state.selectedId) {
        event.preventDefault()
        dispatch({ type: 'field-removed', id: state.selectedId })
        return
      }
      const action = shortcutAction(event, state.selectedId !== null)
      if (action) {
        event.preventDefault()
        dispatch(action)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [state.selectedId])

  return (
    <>
      <StepHeader
        title={state.template.name.trim() || 'Modello senza nome'}
        description="Trascina sul modulo per aggiungere un campo: le modifiche si salvano da sole."
        backLabel="Torna all'elenco dei modelli"
        backText="Torna ai modelli"
        onBackToList={() =>
          void autosave.flush().then(() => appDispatch({ type: 'template-closed' }))
        }
      />
      <main className="flex min-h-0 flex-1 flex-col gap-3 px-7 pt-4 pb-4">
        {pdfFailed && (
          <Banner data-testid="template-editor-pdf-failed">
            Non riesco a mostrare le pagine del PDF. I campi restano dove li hai messi.
          </Banner>
        )}
        {invalid && (
          <Banner data-testid="template-editor-invalid">
            Completa i nomi segnati in rosso: finché mancano, le modifiche non si salvano.
          </Banner>
        )}
        {!invalid && autosave.status === 'failed' && (
          <Banner data-testid="template-editor-save-failed">{GENERIC_ERROR_MESSAGE}</Banner>
        )}
        <div className="flex min-h-0 flex-1 gap-3.5">
          <ToolRail state={state} dispatch={dispatch} />
          <TemplatePages pdf={pdf} state={state} dispatch={dispatch} />
          <aside className="flex w-[348px] shrink-0 flex-col gap-2 overflow-hidden rounded-xl bg-surface-container-low p-4 [--field-bg:var(--surface-container-low)]">
            <SegmentedButton
              aria-label="Pannello"
              className="shrink-0"
              options={PANEL_OPTIONS}
              value={panel}
              onValueChange={(value) => setPanel(value as 'field' | 'template')}
            />
            {panel === 'template' && (
              <TemplateSettings
                template={state.template}
                problems={problems}
                isDefault={isDefault}
                onDefaultChange={(next) =>
                  appDispatch({
                    type: 'preferences-set',
                    preferences: { defaultTemplateId: next ? state.template.id : null }
                  })
                }
                dispatch={dispatch}
              />
            )}
            {panel === 'field' && selected && (
              <FieldProperties key={selected.id} field={selected} dispatch={dispatch} />
            )}
            {panel === 'field' && !selected && (
              <p
                data-testid="field-properties-empty"
                className="px-1 pt-4 text-sm leading-relaxed text-on-surface-variant"
              >
                Scegli un tipo di campo a sinistra e trascina sul modulo dove va scritto. Per
                cambiare un campo, cliccalo con «Sposta».
              </p>
            )}
            <Button
              variant="outlined"
              className="mt-auto shrink-0"
              data-testid="template-test-print"
              disabled={invalid}
              onClick={() => setPreviewing(true)}
            >
              <Icon name="visibility" size={20} />
              Prova di stampa
            </Button>
          </aside>
        </div>
      </main>
      {previewing && (
        <TemplatePreviewDialog template={state.template} onClose={() => setPreviewing(false)} />
      )}
    </>
  )
}

export function TemplateEditorScreen({
  state,
  dispatch
}: TemplateEditorScreenProps): React.JSX.Element {
  const id = state.openTemplateId
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' })

  useEffect(() => {
    if (!id) {
      return
    }
    let cancelled = false
    void window.api
      .getTemplate({ id })
      .then((result) => {
        if (!cancelled) {
          setLoaded(
            result.ok
              ? { status: 'ready', template: result.template, pdf: result.pdf }
              : { status: 'failed' }
          )
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoaded({ status: 'failed' })
        }
      })
    return () => {
      cancelled = true
    }
  }, [id])

  if (loaded.status === 'ready') {
    return (
      <TemplateEditor
        key={loaded.template.id}
        initial={loaded.template}
        pdfData={loaded.pdf}
        appState={state}
        appDispatch={dispatch}
      />
    )
  }

  return (
    <>
      <StepHeader
        title="Modello"
        description="Sto aprendo il modello…"
        backLabel="Torna all'elenco dei modelli"
        backText="Torna ai modelli"
        onBackToList={() => dispatch({ type: 'template-closed' })}
      />
      <main className="flex min-h-0 flex-1 flex-col px-7 pt-4 pb-4">
        {loaded.status === 'failed' && (
          <Banner data-testid="template-editor-error">
            Non riesco ad aprire questo modello. Torna all&apos;elenco e riprova.
          </Banner>
        )}
      </main>
    </>
  )
}
