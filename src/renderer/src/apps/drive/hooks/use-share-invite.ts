import { useState } from 'react'

import type { DriveShareRole } from '@shared/ipc'

import type { SharingEdit } from '@renderer/apps/drive/hooks/use-drive-sharing'
import { addAddresses } from '@renderer/lib/share-invite'

const DEFAULT_ROLE: DriveShareRole = 'writer'

export type ShareInviteControl = {
  readonly emails: ReadonlyArray<string>
  readonly recipients: ReadonlyArray<string>
  readonly draft: string
  readonly invalid: boolean
  readonly role: DriveShareRole
  readonly notify: boolean
  readonly message: string
  readonly failed: ReadonlyArray<string>
  readonly busy: boolean
  readonly setDraft: (text: string) => void
  readonly commit: (text: string) => void
  readonly remove: (email: string) => void
  readonly setRole: (role: DriveShareRole) => void
  readonly setNotify: (notify: boolean) => void
  readonly setMessage: (message: string) => void
  readonly reset: () => void
  readonly submit: () => Promise<void>
}

type Change = (edit: SharingEdit) => Promise<boolean>

function addEdit(
  email: string,
  role: DriveShareRole,
  notify: boolean,
  message: string
): SharingEdit {
  const text = message.trim()
  return notify && text !== ''
    ? { action: 'add', email, role, notify, message: text }
    : { action: 'add', email, role, notify }
}

async function shareEach(
  change: Change,
  emails: ReadonlyArray<string>,
  edit: (email: string) => SharingEdit
): Promise<ReadonlyArray<string>> {
  const failed: string[] = []
  for (const email of emails) {
    if (!(await change(edit(email)))) {
      failed.push(email)
    }
  }
  return failed
}

export function useShareInvite(change: Change, onChanged?: () => void): ShareInviteControl {
  const [emails, setEmails] = useState<ReadonlyArray<string>>([])
  const [draft, setDraftText] = useState('')
  const [invalid, setInvalid] = useState(false)
  const [role, setRole] = useState<DriveShareRole>(DEFAULT_ROLE)
  const [notify, setNotify] = useState(true)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState<ReadonlyArray<string>>([])
  const [busy, setBusy] = useState(false)

  function setDraft(text: string): void {
    setDraftText(text)
    setInvalid(false)
  }

  function commit(text: string): void {
    const parsed = addAddresses(emails, text)
    setEmails(parsed.emails)
    setDraftText(parsed.rest)
    setInvalid(parsed.rest !== '')
  }

  function reset(): void {
    setEmails([])
    setDraft('')
    setRole(DEFAULT_ROLE)
    setNotify(true)
    setMessage('')
    setFailed([])
  }

  async function submit(): Promise<void> {
    const parsed = addAddresses(emails, draft)
    if (parsed.rest !== '') {
      setInvalid(true)
      return
    }
    if (parsed.emails.length === 0) {
      return
    }
    setEmails(parsed.emails)
    setDraftText('')
    setBusy(true)
    const left = await shareEach(change, parsed.emails, (email) =>
      addEdit(email, role, notify, message)
    )
    setBusy(false)
    if (left.length < parsed.emails.length) {
      onChanged?.()
    }
    if (left.length === 0) {
      reset()
      return
    }
    setEmails(left)
    setFailed(left)
  }

  return {
    emails,
    recipients: addAddresses(emails, draft).emails,
    draft,
    invalid,
    role,
    notify,
    message,
    failed,
    busy,
    setDraft,
    commit,
    remove: (email) => setEmails(emails.filter((known) => known !== email)),
    setRole,
    setNotify,
    setMessage,
    reset,
    submit
  }
}
