import { useCallback, useState, type Dispatch } from 'react'

import type { EmlFolderEntry } from '@shared/ipc'

import {
  useDocumentActions,
  type ActionKind,
  type ActionSuccess,
  type DocumentActions
} from '@renderer/hooks/use-document-actions'
import { FAILURE_MESSAGES } from '@renderer/lib/failure-messages'
import { formatAttachmentCount } from '@renderer/lib/format'
import {
  isReady,
  toImportedFile,
  type AppAction,
  type AppState,
  type ReadyFile
} from '@renderer/state/app-state'

export type EmailTarget =
  | { readonly kind: 'listed'; readonly entry: EmlFolderEntry }
  | { readonly kind: 'added'; readonly file: ReadyFile }

export type RowNotice = {
  readonly message: string
  readonly variant: 'error' | 'info'
  readonly testId: string
}

export type EmailRowActions = {
  readonly busyKey: string | null
  readonly notice: RowNotice | null
  readonly actionError: DocumentActions['error']
  readonly choiceFile: ReadyFile | null
  readonly closeChoice: () => void
  readonly putOnDrive: (target: EmailTarget) => Promise<void>
  readonly runAction: (kind: ActionKind, target: EmailTarget) => Promise<void>
}

const LISTED_KEY_PREFIX = 'listed-'
const CHANGED_MESSAGE = "Il file è cambiato nel frattempo: l'elenco è stato aggiornato, riprova."
const OPEN_FAILED_MESSAGE = 'Non sono riuscito ad aprire questa email. Riprova.'
const DRAFT_MESSAGE = 'Si è aperta una nuova email con il documento allegato.'
const MAILTO_MESSAGE =
  'Si è aperto il programma di posta: allega il file dalla cartella che si è aperta.'

function openNotice(message: string, variant: RowNotice['variant'] = 'error'): RowNotice {
  return { message, variant, testId: 'open-error' }
}

function successMessage(result: ActionSuccess): string {
  if (result.kind === 'email') {
    return result.mode === 'draft' ? DRAFT_MESSAGE : MAILTO_MESSAGE
  }
  const failed = result.attachments.failed
  const saved = result.attachments.saved
  const extra = saved > 0 ? ` insieme a ${formatAttachmentCount(saved)}` : ''
  const missing = failed.length > 0 ? ` Non sono stati salvati: ${failed.join(', ')}.` : ''
  return `Salvato: ${result.fileName}${extra}.${missing}`
}

function targetKey(target: EmailTarget): string {
  return target.kind === 'listed' ? target.entry.id : target.file.key
}

type Options = {
  state: AppState
  dispatch: Dispatch<AppAction>
  refreshFolder: () => void
}

export function useEmailRowActions({ state, dispatch, refreshFolder }: Options): EmailRowActions {
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [notice, setNotice] = useState<RowNotice | null>(null)
  const [choiceFile, setChoiceFile] = useState<ReadyFile | null>(null)
  const onSuccess = useCallback(
    (result: ActionSuccess) =>
      setNotice({ message: successMessage(result), variant: 'info', testId: 'action-result' }),
    []
  )
  const actions = useDocumentActions(state, onSuccess)

  async function openListed(entry: EmlFolderEntry): Promise<ReadyFile | null> {
    try {
      const result = await window.api.openListedEml(entry.id)
      const file = toImportedFile(`${LISTED_KEY_PREFIX}${entry.id}`, result)
      if (isReady(file)) {
        const listed: ReadyFile = { ...file, listed: true }
        dispatch({ type: 'listed-file-stored', file: listed })
        return listed
      }
      if (!result.ok && result.reason === 'invalid') {
        setNotice(openNotice(CHANGED_MESSAGE, 'info'))
        refreshFolder()
        return null
      }
      setNotice(openNotice(result.ok ? OPEN_FAILED_MESSAGE : FAILURE_MESSAGES[result.reason]))
    } catch {
      setNotice(openNotice(OPEN_FAILED_MESSAGE))
    }
    return null
  }

  async function withTarget(
    target: EmailTarget,
    action: (file: ReadyFile) => Promise<void> | void
  ): Promise<void> {
    if (busyKey !== null) {
      return
    }
    setNotice(null)
    actions.clearError()
    setBusyKey(targetKey(target))
    try {
      const file = target.kind === 'added' ? target.file : await openListed(target.entry)
      if (file) {
        await action(file)
      }
    } finally {
      setBusyKey(null)
    }
  }

  function startUpload(file: ReadyFile): void {
    if (state.preferences.askBeforeUpload) {
      setChoiceFile(file)
      return
    }
    dispatch({ type: 'file-opened', key: file.key, next: 'folder' })
  }

  return {
    busyKey,
    notice,
    actionError: actions.error,
    choiceFile,
    closeChoice: () => setChoiceFile(null),
    putOnDrive: (target) => withTarget(target, startUpload),
    runAction: (kind, target) => withTarget(target, (file) => actions.run(kind, file))
  }
}
