import type {
  DriveAccessRole,
  DrivePermission,
  DriveShareRole,
  DriveSharingFailureReason
} from '@shared/ipc'

export const MY_DRIVE_ID = 'root'

export const ROLE_LABELS: Readonly<Record<DriveAccessRole, string>> = {
  owner: 'Proprietario',
  organizer: 'Gestore',
  fileOrganizer: 'Gestore dei contenuti',
  writer: 'Può modificare',
  commenter: 'Può commentare',
  reader: 'Può solo vedere'
}

export type ShareRoleOption = {
  readonly value: DriveShareRole
  readonly label: string
  readonly description: string
  readonly icon: string
  readonly ability: string
  readonly fileAbility: string
}

export const SHARE_ROLE_OPTIONS: ReadonlyArray<ShareRoleOption> = [
  {
    value: 'reader',
    label: ROLE_LABELS.reader,
    description: 'Apre e scarica i file. Non può cambiare niente.',
    icon: 'visibility',
    ability: 'aprire e scaricare i file',
    fileAbility: 'aprirlo e scaricarlo'
  },
  {
    value: 'commenter',
    label: ROLE_LABELS.commenter,
    description: 'Come sopra, e in più lascia commenti.',
    icon: 'comment',
    ability: 'aprire i file e lasciare commenti',
    fileAbility: 'aprirlo e lasciare commenti'
  },
  {
    value: 'writer',
    label: ROLE_LABELS.writer,
    description: 'Aggiunge, modifica e cancella i file della cartella.',
    icon: 'edit',
    ability: 'aggiungere, modificare e cancellare i file',
    fileAbility: 'modificarlo'
  }
]

export const SHARING_ERROR_MESSAGES: Readonly<Record<DriveSharingFailureReason, string>> = {
  invalid: 'Questo elemento non si può condividere da qui.',
  'not-configured': "Google Drive non è configurato in questa versione dell'app.",
  'auth-required': 'Collega di nuovo Google Drive e riprova.',
  'not-found': 'Questo elemento non è più su Drive.',
  'access-denied': 'Non hai il permesso di cambiare chi ha accesso.',
  'blocked-by-policy': 'La tua organizzazione non permette questa condivisione.',
  'invalid-recipient':
    "Non riesco a condividere con questo indirizzo. Controlla l'email o lascia attiva «Avvisale via email».",
  failed: 'Non riesco ad aggiornare la condivisione. Riprova.'
}

const MAX_EMAIL_LENGTH = 254
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i
const EDITABLE_ROLES: ReadonlyArray<DriveAccessRole> = ['reader', 'commenter', 'writer']
const EDITABLE_KINDS: ReadonlyArray<DrivePermission['kind']> = ['user', 'group']

export function isValidEmail(value: string): boolean {
  return value.length <= MAX_EMAIL_LENGTH && EMAIL_PATTERN.test(value)
}

export function personName(permission: DrivePermission): string {
  if (permission.kind === 'domain') {
    return `Tutti in ${permission.domain ?? 'questa organizzazione'}`
  }
  return permission.name ?? permission.email ?? 'Persona sconosciuta'
}

export function isEditable(permission: DrivePermission): boolean {
  return (
    !permission.inherited &&
    EDITABLE_KINDS.includes(permission.kind) &&
    EDITABLE_ROLES.includes(permission.role)
  )
}

export function linkState(permissions: ReadonlyArray<DrivePermission>): {
  readonly enabled: boolean
  readonly locked: boolean
} {
  const links = permissions.filter((permission) => permission.kind === 'anyone')
  return {
    enabled: links.length > 0,
    locked: links.length > 0 && links.every((permission) => permission.inherited)
  }
}
