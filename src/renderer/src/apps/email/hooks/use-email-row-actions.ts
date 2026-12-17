import { useCallback, useRef, useState, type Dispatch } from 'react'

import type { EmlFolderEntry, EmlParseResult } from '@shared/ipc'
import { MAX_STORED_EMAILS } from '@shared/limits'
import type { MailboxEntry } from '@shared/mailbox'

import {
  useDocumentActions,
  type ActionKind,
  type ActionSuccess,
  type DocumentActions
} from '@renderer/apps/email/hooks/use-document-actions'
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
}

export type RowNotice = {
  readonly message: string
  readonly variant: 'error' | 'info'
  readonly testId: string
}

export type BusyAction = 'open' | 'drive' | 'save'

export type EmailRowActions = {
  readonly busyKey: string | null
  readonly busyAction: BusyAction | null
  readonly notice: RowNotice | null
  readonly actionError: DocumentActions['error']
  readonly choiceFile: ReadyFile | null
  readonly closeChoice: () => void
  readonly previewFile: ReadyFile | null
  readonly previewLoading: boolean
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

function openNotice(message: string, variant: RowNotice['variant'] = 'error'): RowNotice {
  return { message, variant, testId: 'open-error' }
}

function successMessage(result: ActionSuccess): string {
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
  const [busyAction, setBusyAction] = useState<BusyAction | null>(null)
  const [notice, setNotice] = useState<RowNotice | null>(null)
  const [choiceFile, setChoiceFile] = useState<ReadyFile | null>(null)
  const [previewFile, setPreviewFile] = useState<ReadyFile | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const readToken = useRef(0)
  const onSuccess = useCallback(
    (result: ActionSuccess) =>
      setNotice({ message: successMessage(result), variant: 'info', testId: 'action-result' }),
    []
  )
  const actions = useDocumentActions(state, onSuccess)

  function cachedFile(target: RemoteTarget): ReadyFile | null {
    if (state.email.files.length >= MAX_STORED_EMAILS) {
      return null
    }
    const key = `${KEY_PREFIXES[target.kind]}${target.entry.id}`
    const found = state.email.files.find((file) => file.key === key)
    return found !== undefined && isReady(found) ? found : null
  }

  async function openListed(target: RemoteTarget): Promise<ReadyFile | null> {
    const cached = cachedFile(target)
    if (cached) {
      return cached
    }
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
    kind: BusyAction,
    action: (file: ReadyFile) => Promise<void> | void
  ): Promise<void> {
    const reading = kind === 'open'
    if (busyKey !== null) {
      return
    }
    setNotice(null)
    actions.clearError()
    setBusyKey(targetKey(target))
    setBusyAction(kind)
    readToken.current += 1
    const token = readToken.current
    setPreviewLoading(reading && target.kind !== 'added' && cachedFile(target) === null)
    try {
      const file = target.kind === 'added' ? target.file : await openListed(target)
      if (file && (!reading || token === readToken.current)) {
        await action(file)
      }
    } finally {
      if (reading && token === readToken.current) {
        setPreviewLoading(false)
      }
      setBusyKey(null)
      setBusyAction(null)
    }
  }

  function closePreview(): void {
    readToken.current += 1
    setPreviewLoading(false)
    setPreviewFile(null)
  }

  function startUpload(file: ReadyFile): void {
    setChoiceFile(file)
  }

  const putOnDrive = (target: EmailTarget): Promise<void> =>
    withTarget(target, 'drive', (file) => {
      closePreview()
      startUpload(file)
    })
  const openPreview = (target: EmailTarget): Promise<void> =>
    withTarget(target, 'open', setPreviewFile)
  const runAction = (kind: ActionKind, target: EmailTarget): Promise<void> =>
    withTarget(target, 'save', (file) => actions.run(kind, file))

  return {
    busyKey,
    busyAction,
    notice,
    actionError: actions.error,
    choiceFile,
    closeChoice: () => setChoiceFile(null),
    previewFile,
    previewLoading,
    closePreview,
    putOnDrive,
    runAction,
    handlersFor: (target) => ({
      onOpen: () => void openPreview(target),
      onPutOnDrive: () => void putOnDrive(target),
      onSave: () => void runAction('save', target)
    })
  }
}
