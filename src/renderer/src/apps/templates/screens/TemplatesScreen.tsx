import { useState, type Dispatch } from 'react'

import type { TemplateSummary } from '@shared/template'

import { LoadingState } from '@renderer/apps/email/components/EmailListStates'
import { RemoveTemplateDialog } from '@renderer/apps/templates/components/RemoveTemplateDialog'
import { TemplateViewDialog } from '@renderer/apps/templates/components/TemplateViewDialog'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { DataListAction, DataListColumns, DataListRow } from '@renderer/components/ui/data-list'
import { Icon } from '@renderer/components/ui/icon'
import { useTemplates } from '@renderer/apps/templates/hooks/use-templates'
import {
  importFailureMessage,
  TEMPLATE_DUPLICATE_ERROR,
  templateDetail,
  TEMPLATES_LIST_ERROR
} from '@renderer/lib/template-messages'
import {
  discardTemplateFill,
  fillTemplate,
  openTemplate,
  resumeTemplateFill
} from '@renderer/intents/intents'
import { TopAppBar } from '@renderer/shell/TopAppBar'
import { unfinishedFormFill, type AppAction, type AppState } from '@renderer/state/app-state'

type TemplatesScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

function DefaultBadge(): React.JSX.Element {
  return (
    <span
      data-testid="template-default-badge"
      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success-container px-2.5 py-0.5 text-xs font-semibold text-success"
    >
      <Icon name="star" size={14} filled />
      Predefinito
    </span>
  )
}

function EmptyTemplates({
  disabled,
  onImport
}: {
  disabled: boolean
  onImport: () => void
}): React.JSX.Element {
  return (
    <div
      data-testid="templates-empty"
      className="flex flex-col items-center gap-2 px-6 py-10 text-center"
    >
      <Icon name="assignment" size={48} className="text-on-surface-variant" />
      <p className="text-lg font-medium">Non hai ancora nessun modello</p>
      <p className="max-w-[460px] text-sm leading-relaxed text-on-surface-variant">
        Carica il PDF di un modulo, come l&apos;Ordine di Servizio, e indica dove scrivere i dati.
        Poi potrai compilarlo partendo da un&apos;email.
      </p>
      <Button
        size="lg"
        className="mt-4"
        data-testid="templates-import"
        disabled={disabled}
        onClick={onImport}
      >
        <Icon name="add" size={22} />
        Aggiungi un modello da PDF
      </Button>
      <p className="text-sm text-on-surface-variant">Oppure trascina qui il PDF del modulo</p>
    </div>
  )
}

function NewTemplateRow({
  disabled,
  onClick
}: {
  disabled: boolean
  onClick: () => void
}): React.JSX.Element {
  return (
    <DataListRow>
      <button
        type="button"
        data-testid="templates-import"
        disabled={disabled}
        onClick={onClick}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-4 rounded-md px-4 py-3.5 text-left text-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:cursor-default disabled:opacity-60"
      >
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-primary">
          <Icon name="add" size={24} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-medium">Aggiungi un modello da PDF</span>
          <span className="mt-0.5 block truncate text-sm text-on-surface-variant">
            Oppure trascina qui il PDF del modulo
          </span>
        </span>
      </button>
    </DataListRow>
  )
}

type TemplateRowProps = {
  template: TemplateSummary
  isDefault: boolean
  onView: () => void
  onFill: () => void
  onEdit: () => void
  onToggleDefault: () => void
  onDuplicate: () => void
  onRemove: () => void
}

function TemplateRow({
  template,
  isDefault,
  onView,
  onFill,
  onEdit,
  onToggleDefault,
  onDuplicate,
  onRemove
}: TemplateRowProps): React.JSX.Element {
  return (
    <DataListRow
      data-testid={`template-row-${template.id}`}
      actions={
        <>
          <DataListAction
            icon="edit"
            label="Modifica"
            variant="tonal"
            aria-label={`Modifica i campi di «${template.name}»`}
            data-testid={`template-edit-${template.id}`}
            onClick={onEdit}
          />
          <DataListAction
            icon="assignment"
            label="Compila"
            variant="tertiary"
            aria-label={`Compila «${template.name}»`}
            data-testid={`template-fill-${template.id}`}
            onClick={onFill}
          />
        </>
      }
      menu={{
        testId: `template-menu-${template.id}`,
        label: `Altre azioni per «${template.name}»`,
        items: [
          {
            id: 'default',
            icon: 'star',
            filled: isDefault,
            label: isDefault ? 'Non usarlo più come predefinito' : 'Usalo come predefinito',
            onSelect: onToggleDefault
          },
          { id: 'duplicate', icon: 'content_copy', label: 'Duplica', onSelect: onDuplicate },
          { id: 'remove', icon: 'delete', label: 'Elimina', danger: true, onSelect: onRemove }
        ]
      }}
    >
      <button
        type="button"
        data-testid={`template-open-${template.id}`}
        onClick={onView}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-4 rounded-md px-4 py-3.5 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
      >
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-tertiary-container text-on-tertiary-container">
          <Icon name="assignment" size={26} filled />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-base font-medium">{template.name}</span>
            {isDefault && <DefaultBadge />}
          </span>
          <span className="mt-0.5 block truncate text-sm text-on-surface-variant">
            {templateDetail(template)}
          </span>
        </span>
      </button>
    </DataListRow>
  )
}

export function TemplatesScreen({ state, dispatch }: TemplatesScreenProps): React.JSX.Element {
  const { templates, loading, failed, importPdf, importPdfFile, remove, duplicate } = useTemplates()
  const [dragging, setDragging] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [viewing, setViewing] = useState<TemplateSummary | null>(null)
  const [removing, setRemoving] = useState<TemplateSummary | null>(null)
  const defaultId = state.shared.preferences.defaultTemplateId

  const setDefault = (id: string | null): void =>
    dispatch({ type: 'preferences-set', preferences: { defaultTemplateId: id } })

  async function startImport(file?: File): Promise<void> {
    setImporting(true)
    setImportError(null)
    const result = await (file ? importPdfFile(file) : importPdf())
    setImporting(false)
    if (result.ok) {
      dispatch(openTemplate(result.template.id))
      return
    }
    setImportError(importFailureMessage(result.reason))
  }

  async function startDuplicate(id: string): Promise<void> {
    setImportError(null)
    if (!(await duplicate(id))) {
      setImportError(TEMPLATE_DUPLICATE_ERROR)
    }
  }

  function removed(id: string): void {
    setRemoving(null)
    if (defaultId === id) {
      setDefault(null)
    }
  }

  const error = importError ?? (failed ? TEMPLATES_LIST_ERROR : null)
  const formFill = unfinishedFormFill(state)

  return (
    <>
      <TopAppBar title="Modelli" />
      <main className="flex min-h-0 flex-1 flex-col px-7 pt-4 pb-5">
        {formFill && (
          <Banner
            variant="info"
            icon="pending_actions"
            className="mb-3"
            data-testid="templates-fill-pending"
            actionLabel="Riprendi"
            onAction={() => dispatch(resumeTemplateFill)}
            secondaryActionLabel="Elimina"
            onSecondaryAction={() => dispatch(discardTemplateFill)}
          >
            <b>Hai un modulo da finire</b>
            {formFill.source ? ` partendo da «${formFill.source.name}».` : '.'}
          </Banner>
        )}
        {error && (
          <Banner data-testid="templates-error" className="mt-4">
            {error}
          </Banner>
        )}
        <div
          data-testid="templates-drop"
          data-dragging={dragging}
          className="@container mt-1 min-h-0 flex-1 overflow-y-auto rounded-xl border-2 border-transparent bg-surface-container-low px-2 pb-3 transition-[background-color,border-color] data-[dragging=true]:border-dashed data-[dragging=true]:border-primary data-[dragging=true]:bg-primary-container/40"
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={(event) => {
            if (!(
              event.relatedTarget instanceof Node &&
              event.currentTarget.contains(event.relatedTarget)
            )) {
              setDragging(false)
            }
          }}
          onDrop={(event) => {
            event.preventDefault()
            setDragging(false)
            const file = event.dataTransfer.files[0]
            if (file && !importing) {
              void startImport(file)
            }
          }}
        >
          <DataListColumns name="Modello" detail="" wideMain />
          {loading && <LoadingState />}
          {!loading && templates?.length === 0 && (
            <EmptyTemplates disabled={importing} onImport={() => void startImport()} />
          )}
          {templates && templates.length > 0 && (
            <ul>
              {templates.map((template) => (
                <TemplateRow
                  key={template.id}
                  template={template}
                  isDefault={template.id === defaultId}
                  onView={() => setViewing(template)}
                  onFill={() => dispatch(fillTemplate(template.id))}
                  onEdit={() => dispatch(openTemplate(template.id))}
                  onToggleDefault={() => setDefault(template.id === defaultId ? null : template.id)}
                  onDuplicate={() => void startDuplicate(template.id)}
                  onRemove={() => setRemoving(template)}
                />
              ))}
              <NewTemplateRow disabled={importing} onClick={() => void startImport()} />
            </ul>
          )}
        </div>
        {viewing && (
          <TemplateViewDialog
            template={viewing}
            onFill={() => dispatch(fillTemplate(viewing.id))}
            onEdit={() => dispatch(openTemplate(viewing.id))}
            onClose={() => setViewing(null)}
          />
        )}
        {removing && (
          <RemoveTemplateDialog
            template={removing}
            remove={remove}
            onClose={() => setRemoving(null)}
            onRemoved={() => removed(removing.id)}
          />
        )}
      </main>
    </>
  )
}
