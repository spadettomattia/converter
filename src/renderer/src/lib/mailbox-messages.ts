import {
  INBOX_PATH,
  type MailboxFailureReason,
  type MailboxFolder,
  type MailboxSpecialUse
} from '@shared/mailbox'

export const MAILBOX_FAILURE_MESSAGES: Readonly<Record<MailboxFailureReason, string>> = {
  invalid: 'Alcuni dati non sono scritti correttamente. Controllali e riprova.',
  auth: 'Indirizzo o password non corretti, oppure la casella non permette l’accesso IMAP.',
  unreachable:
    'Non riesco a raggiungere il server della posta. Controlla il nome del server e la connessione a internet.',
  tls: 'Non riesco a verificare che la connessione con il server sia sicura. Controlla le impostazioni del server.',
  timeout: 'Il server della posta ci mette troppo a rispondere. Riprova tra poco.',
  'not-connected': 'La casella non è più collegata. Collegala di nuovo.',
  'folder-unavailable': 'Non trovo più questa cartella nella casella.',
  failed: 'Qualcosa non ha funzionato con la casella. Riprova.'
}

export const MAILBOX_AUTH_BANNER = 'Accesso alla casella non riuscito: aggiorna la password.'

const SPECIAL_USE_LABELS: Readonly<Record<MailboxSpecialUse, string>> = {
  inbox: 'Posta in arrivo',
  sent: 'Posta inviata',
  drafts: 'Bozze',
  trash: 'Cestino',
  junk: 'Spam',
  archive: 'Archivio'
}

export function mailboxFolderLabel(
  folder: Pick<MailboxFolder, 'path' | 'name'> & {
    readonly specialUse?: MailboxSpecialUse | null
  }
): string {
  if (folder.path.toUpperCase() === INBOX_PATH) {
    return SPECIAL_USE_LABELS.inbox
  }
  return folder.specialUse ? SPECIAL_USE_LABELS[folder.specialUse] : folder.name
}
