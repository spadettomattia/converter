import { useCallback, useState, type Dispatch } from 'react'

import type { EmlFolderEntry, EmlParseResult } from '@shared/ipc'
import type { MailboxEntry } from '@shared/mailbox'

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
  | { readonly kind: 'mailbox'; readonly entry: MailboxEntry }

type RemoteTarget = Exclude<EmailTarget, { kind: 'added' }>

export type SourceRefreshers = Readonly<Record<RemoteTarget['kind'], () => void>>

export type RowHandlers = {
  readonly onOpen: () => void
  readonly onPutOnDrive: () => void
  readonly onSave: () => void
  readonly onSendEmail: () => void
}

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
  readonly previewFile: ReadyFile | null
  readonly closePreview: () => void
  readonly putOnDrive: (target: EmailTarget) => Promise<void>
  readonly runAction: (kind: ActionKind, target: EmailTarget) => Promise<void>
  readonly handlersFor: (target: EmailTarget) => RowHandlers
}

const KEY_PREFIXES: Readonly<Record<RemoteTarget['kind'], string>> = {
  listed: 'listed-',
  mailbox: 'mailbox-'
}
const CHANGED_MESSAGES: Readonly<Record<RemoteTarget['kind'], string>> = {
  listed: "Il file è cambiato nel frattempo: l'elenco è stato aggiornato, riprova.",
  mailbox: "Questa email non è più nella casella: l'elenco è stato aggiornato, riprova."
}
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

export function targetKey(target: EmailTarget): string {
  switch (target.kind) {
    case 'added':
      return target.file.key
    case 'listed':
      return target.entry.id
    case 'mailbox':
      return `${KEY_PREFIXES.mailbox}${target.entry.id}`
  }
}

function openRemote(target: RemoteTarget): Promise<EmlParseResult> {
  return target.kind === 'listed'
    ? window.api.openListedEml(target.entry.id)
    : window.api.openMailboxMessage(target.entry.id)
}

type Options = {
  state: AppState
  dispatch: Dispatch<AppAction>
  refresh: SourceRefreshers
}

export function useEmailRowActions({ state, dispatch, refresh }: Options): EmailRowActions {
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [notice, setNotice] = useState<RowNotice | null>(null)
  const [choiceFile, setChoiceFile] = useState<ReadyFile | null>(null)
  const [previewFile, setPreviewFile] = useState<ReadyFile | null>(null)
  const onSuccess = useCallback(
    (result: ActionSuccess) =>
      setNotice({ message: successMessage(result), variant: 'info', testId: 'action-result' }),
    []
  )
  const actions = useDocumentActions(state, onSuccess)

  async function openListed(target: RemoteTarget): Promise<ReadyFile | null> {
    try {
      const result = await openRemote(target)
      const file = toImportedFile(`${KEY_PREFIXES[target.kind]}${target.entry.id}`, result)
      if (isReady(file)) {
        const listed: ReadyFile = { ...file, listed: true }
        dispatch({ type: 'listed-file-stored', file: listed })
        return listed
      }
      if (!result.ok && result.reason === 'invalid') {
        setNotice(openNotice(CHANGED_MESSAGES[target.kind], 'info'))
        refresh[target.kind]()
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
      const file = target.kind === 'added' ? target.file : await openListed(target)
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

  const putOnDrive = (target: EmailTarget): Promise<void> =>
    withTarget(target, (file) => {
      setPreviewFile(null)
      startUpload(file)
    })
  const openPreview = (target: EmailTarget): Promise<void> => withTarget(target, setPreviewFile)
  const runAction = (kind: ActionKind, target: EmailTarget): Promise<void> =>
    withTarget(target, (file) => actions.run(kind, file))

  return {
    busyKey,
    notice,
    actionError: actions.error,
    choiceFile,
    closeChoice: () => setChoiceFile(null),
    previewFile,
    closePreview: () => setPreviewFile(null),
    putOnDrive,
    runAction,
    handlersFor: (target) => ({
      onOpen: () => void openPreview(target),
      onPutOnDrive: () => void putOnDrive(target),
      onSave: () => void runAction('save', target),
      onSendEmail: () => void runAction('email', target)
    })
  }
}
