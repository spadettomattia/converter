export const ACTIVITY_APPS = ['email', 'drive', 'templates'] as const

export type ActivityApp = (typeof ACTIVITY_APPS)[number]

export const ACTIVITY_KIND_APPS = {
  'document-exported': 'email',
  'email-uploaded': 'email',
  'attachments-uploaded': 'email',
  'file-uploaded': 'drive',
  'folder-created': 'drive',
  'item-renamed': 'drive',
  'item-trashed': 'drive',
  'sharing-changed': 'drive',
  'form-uploaded': 'templates',
  'template-imported': 'templates',
  'template-duplicated': 'templates',
  'template-removed': 'templates'
} as const satisfies Readonly<Record<string, ActivityApp>>

export type ActivityKind = keyof typeof ACTIVITY_KIND_APPS

export const MAX_ACTIVITY_ENTRIES = 1000

export type ActivityTarget = {
  readonly fileId?: string
  readonly folderId?: string
  readonly templateId?: string
}

export type ActivityEntry = {
  readonly id: string
  readonly app: ActivityApp
  readonly kind: ActivityKind
  readonly at: string
  readonly title: string
  readonly target?: ActivityTarget
  readonly place?: string
  readonly count?: number
}

export type ActivityInput = Omit<ActivityEntry, 'id' | 'app' | 'at'>

export type ActivityListRequest = {
  readonly app?: ActivityApp
  readonly limit?: number
}

export type ActivityListResult =
  | { readonly ok: true; readonly entries: ReadonlyArray<ActivityEntry> }
  | { readonly ok: false; readonly reason: 'invalid' }
