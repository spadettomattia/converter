export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file'
export const GOOGLE_CONTACTS_SCOPE = 'https://www.googleapis.com/auth/contacts.readonly'
export const GOOGLE_OTHER_CONTACTS_SCOPE = 'https://www.googleapis.com/auth/contacts.other.readonly'
export const GOOGLE_CONTACT_SCOPES: ReadonlyArray<string> = [
  GOOGLE_CONTACTS_SCOPE,
  GOOGLE_OTHER_CONTACTS_SCOPE
]
export const GOOGLE_AUTH_URL_PREFIX = 'https://accounts.google.com/'
export const DRIVE_FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder'
export const DRIVE_FILE_ID_PATTERN = /^[A-Za-z0-9_-]{10,200}$/
export const DRIVE_FILE_URL_PREFIX = 'https://drive.google.com/file/d/'
export const DRIVE_FOLDER_URL_PREFIX = 'https://drive.google.com/drive/folders/'

export type GoogleConfig = {
  readonly clientId: string
  readonly clientSecret: string
}

type GoogleEnv = {
  readonly clientId?: string
  readonly clientSecret?: string
}

export function createGoogleConfig({ clientId, clientSecret }: GoogleEnv): GoogleConfig | null {
  const id = clientId?.trim() ?? ''
  const secret = clientSecret?.trim() ?? ''
  return id === '' || secret === '' ? null : { clientId: id, clientSecret: secret }
}

export function googleConfigFromEnv(): GoogleConfig | null {
  return createGoogleConfig({
    clientId: import.meta.env.MAIN_VITE_GOOGLE_CLIENT_ID,
    clientSecret: import.meta.env.MAIN_VITE_GOOGLE_CLIENT_SECRET
  })
}
