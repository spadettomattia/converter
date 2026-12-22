import type { DocNode } from './document'
import type { EmailAddress, EmailDocument } from './email'
import type { OutputFormat } from './output-format'
import type { TemplateFillRequest } from './template'

export const IPC_CHANNELS = {
  parseEml: 'eml:parse',
  openEmlDialog: 'eml:open-dialog',
  removeEmail: 'eml:remove',
  exportDocument: 'document:export',
  driveStatus: 'drive:status',
  driveUpload: 'drive:upload',
  driveConnect: 'drive:connect',
  driveListFolders: 'drive:list-folders',
  driveCreateFolder: 'drive:create-folder',
  drivePickFolder: 'drive:pick-folder',
  driveCancelAuth: 'drive:cancel-auth',
  driveDisconnect: 'drive:disconnect',
  driveOpenFile: 'drive:open-file',
  driveUploadAttachments: 'drive:upload-attachments',
  driveUploadForm: 'drive:upload-form',
  driveSharing: 'drive:sharing',
  driveChangeSharing: 'drive:change-sharing',
  driveHistory: 'drive:history',
  driveContacts: 'drive:contacts',
  driveCloudStatus: 'drive:cloud-status',
  driveTrash: 'drive:trash',
  driveRename: 'drive:rename',
  driveReadDocument: 'drive:read-document',
  openAttachment: 'attachment:open',
  listEmlFolder: 'eml:list-folder',
  chooseEmlFolder: 'eml:choose-folder',
  useDownloadsFolder: 'eml:use-downloads',
  openListedEml: 'eml:open-listed',
  updateReady: 'update:ready',
  updateState: 'update:state',
  updateDownload: 'update:download',
  updateProgress: 'update:progress',
  updateInstall: 'update:install',
  mailboxStatus: 'mailbox:status',
  mailboxConnect: 'mailbox:connect',
  mailboxDisconnect: 'mailbox:disconnect',
  mailboxFolders: 'mailbox:folders',
  mailboxSelectFolder: 'mailbox:select-folder',
  mailboxList: 'mailbox:list',
  mailboxOpen: 'mailbox:open',
  mailboxContacts: 'mailbox:contacts',
  templatesList: 'templates:list',
  templatesImport: 'templates:import',
  templatesImportFile: 'templates:import-file',
  templatesGet: 'templates:get',
  templatesSave: 'templates:save',
  templatesRemove: 'templates:remove',
  templatesPreview: 'templates:preview',
  templatesDuplicate: 'templates:duplicate',
  templatesFill: 'templates:fill',
  templatesNumber: 'templates:number',
  activityList: 'activity:list',
  activityClear: 'activity:clear',
  themeSet: 'theme:set',
  titleBarDim: 'title-bar:dim'
} as const

export type EmlFileEntry = {
  readonly name: string
  readonly data: Uint8Array
}

export type EmlFailureReason =
  'extension' | 'empty' | 'too-large' | 'parse' | 'invalid' | 'unavailable'

export type EmlParseResult = {
  readonly name: string
  readonly size: number
} & (
  | { readonly ok: true; readonly emailId: string; readonly document: EmailDocument }
  | { readonly ok: false; readonly reason: EmlFailureReason }
)

export type EmlFolderEntry = {
  readonly id: string
  readonly fileName: string
  readonly subject: string
  readonly from: EmailAddress | null
  readonly date: string | null
  readonly size: number
  readonly modifiedAt: string
  readonly attachments: ReadonlyArray<string>
}

export type EmlFolderListing = {
  readonly folderLabel: string
  readonly isDownloads: boolean
  readonly entries: ReadonlyArray<EmlFolderEntry>
}

export type ExportRequest = {
  readonly emailId: string
  readonly format: OutputFormat
  readonly content: DocNode
  readonly includeAttachments: boolean
}

export type ExportFailureReason = 'cancelled' | 'invalid' | 'doc-unavailable' | 'failed'

export type SavedAttachments = {
  readonly saved: number
  readonly failed: ReadonlyArray<string>
}

export type ExportResult =
  | { readonly ok: true; readonly fileName: string; readonly attachments: SavedAttachments }
  | { readonly ok: false; readonly reason: ExportFailureReason }

export type DriveStatus = {
  readonly configured: boolean
  readonly connected: boolean
}

export type DriveUploadFailureReason =
  | 'not-configured'
  | 'cancelled'
  | 'auth-required'
  | 'access-denied'
  | 'folder-unavailable'
  | 'invalid'
  | 'doc-unavailable'
  | 'failed'

export type DriveItemAccess = {
  readonly people: ReadonlyArray<string>
  readonly anyoneWithLink: boolean
  readonly canShare: boolean
  readonly canTrash: boolean
  readonly canRename: boolean
}

export type DriveFolder = {
  readonly id: string
  readonly name: string
  readonly ownerName: string | null
  readonly ownedByMe: boolean
  readonly canAddChildren: boolean
  readonly lastUsedAt: string | null
  readonly modifiedTime: string | null
  readonly access: DriveItemAccess
}

export type DriveFileItem = {
  readonly id: string
  readonly name: string
  readonly mimeType: string
  readonly modifiedTime: string | null
  readonly ownedByMe: boolean
  readonly shared: boolean
  readonly access: DriveItemAccess
}

export type DriveTrashRequest = {
  readonly fileId: string
}

export type DriveTrashResult =
  | { readonly ok: true }
  | {
      readonly ok: false
      readonly reason:
        'invalid' | 'not-configured' | 'auth-required' | 'access-denied' | 'not-found' | 'failed'
    }

export type DriveRenameRequest = {
  readonly fileId: string
  readonly name: string
}

export type DriveRenameResult =
  | { readonly ok: true }
  | {
      readonly ok: false
      readonly reason:
        'invalid' | 'not-configured' | 'auth-required' | 'access-denied' | 'not-found' | 'failed'
    }

export type DriveConnectResult =
  | { readonly ok: true }
  | {
      readonly ok: false
      readonly reason: 'not-configured' | 'cancelled' | 'access-denied' | 'failed'
    }

export type DriveFolderListRequest =
  { readonly section: 'shared' | 'mine' } | { readonly parentId: string }

export type DriveFolderListResult =
  | {
      readonly ok: true
      readonly folders: ReadonlyArray<DriveFolder>
      readonly files: ReadonlyArray<DriveFileItem>
    }
  | {
      readonly ok: false
      readonly reason: 'not-configured' | 'auth-required' | 'folder-unavailable' | 'failed'
    }

export type DriveCreateFolderRequest = {
  readonly parentId: string
  readonly name: string
}

export type DriveCreateFolderResult =
  | { readonly ok: true; readonly folder: DriveFolder }
  | {
      readonly ok: false
      readonly reason:
        | 'invalid'
        | 'not-configured'
        | 'auth-required'
        | 'folder-unavailable'
        | 'access-denied'
        | 'failed'
    }

export type DriveUploadRequest = ExportRequest & { readonly folderId: string }

export type DriveFormUploadRequest = {
  readonly folderId: string
  readonly form: TemplateFillRequest
  readonly fileName?: string
}

export type DriveDocumentRequest = { readonly fileId: string }

export type DriveDocumentEmail = {
  readonly subject: string
  readonly from: EmailAddress | null
  readonly date: string | null
}

export type DriveDocumentContent =
  | { readonly kind: 'pdf'; readonly data: Uint8Array }
  | { readonly kind: 'html'; readonly html: string; readonly text: string }

export type DriveDocument = {
  readonly fileId: string
  readonly name: string
  readonly folder: { readonly id: string; readonly name: string } | null
  readonly email: DriveDocumentEmail | null
  readonly content: DriveDocumentContent
}

export type DriveDocumentFailureReason =
  | 'not-configured'
  | 'auth-required'
  | 'access-denied'
  | 'not-found'
  | 'unsupported'
  | 'too-large'
  | 'unreadable'
  | 'invalid'
  | 'failed'

export type DriveDocumentResult =
  | { readonly ok: true; readonly document: DriveDocument }
  | { readonly ok: false; readonly reason: DriveDocumentFailureReason }

export type DriveAttachmentFailure = {
  readonly id: string
  readonly filename: string
}

export type DriveAttachmentsOutcome = {
  readonly uploaded: number
  readonly failed: ReadonlyArray<DriveAttachmentFailure>
}

export type DriveUploadResult =
  | {
      readonly ok: true
      readonly fileName: string
      readonly fileId: string
      readonly folderName: string
      readonly folderId: string
      readonly attachments: DriveAttachmentsOutcome
    }
  | { readonly ok: false; readonly reason: DriveUploadFailureReason }

export type DriveAttachmentsRequest = {
  readonly emailId: string
  readonly folderId: string
  readonly attachmentIds: ReadonlyArray<string>
}

export type DriveAttachmentsResult =
  | ({ readonly ok: true } & DriveAttachmentsOutcome)
  | { readonly ok: false; readonly reason: DriveUploadFailureReason }

export type OpenAttachmentRequest = {
  readonly emailId: string
  readonly attachmentId: string
}

export type OpenAttachmentResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: 'blocked' | 'not-found' | 'failed' }

export type DriveOpenFileRequest = {
  readonly fileId: string
  readonly folder?: boolean
}

export type DrivePickFolderResult =
  | { readonly ok: true; readonly folder: DriveFolder }
  | {
      readonly ok: false
      readonly reason: 'not-configured' | 'cancelled' | 'access-denied' | 'failed'
    }

export const DRIVE_SHARE_ROLES = ['reader', 'commenter', 'writer'] as const

export type DriveShareRole = (typeof DRIVE_SHARE_ROLES)[number]

export type DriveAccessRole = DriveShareRole | 'owner' | 'organizer' | 'fileOrganizer'

export type DrivePermission = {
  readonly id: string
  readonly kind: 'user' | 'group' | 'domain' | 'anyone'
  readonly role: DriveAccessRole
  readonly email: string | null
  readonly name: string | null
  readonly domain: string | null
  readonly inherited: boolean
}

export type DriveSharing = {
  readonly fileId: string
  readonly name: string
  readonly isFolder: boolean
  readonly canShare: boolean
  readonly permissions: ReadonlyArray<DrivePermission>
}

export type DriveSharingRequest = {
  readonly fileId: string
}

export type DriveSharingChange =
  | {
      readonly action: 'add'
      readonly fileId: string
      readonly email: string
      readonly role: DriveShareRole
      readonly notify: boolean
      readonly message?: string
    }
  | {
      readonly action: 'update'
      readonly fileId: string
      readonly permissionId: string
      readonly role: DriveShareRole
    }
  | { readonly action: 'remove'; readonly fileId: string; readonly permissionId: string }
  | { readonly action: 'link'; readonly fileId: string; readonly enabled: boolean }

export type DriveSharingFailureReason =
  | 'invalid'
  | 'not-configured'
  | 'auth-required'
  | 'not-found'
  | 'access-denied'
  | 'blocked-by-policy'
  | 'invalid-recipient'
  | 'failed'

export type DriveSharingResult =
  | { readonly ok: true; readonly sharing: DriveSharing }
  | { readonly ok: false; readonly reason: DriveSharingFailureReason }

export type DriveHistoryEntry = {
  readonly fileId: string
  readonly fileName: string
  readonly folderId: string
  readonly folderName: string
  readonly attachments: number
  readonly uploadedAt: string
}

export type DriveRecipient = {
  readonly email: string
  readonly name: string | null
  readonly lastSharedAt: string
}

export type DriveHistory = {
  readonly uploads: ReadonlyArray<DriveHistoryEntry>
  readonly recipients: ReadonlyArray<DriveRecipient>
}

export type DriveContact = {
  readonly email: string
  readonly name: string | null
}

export type DriveContactsResult =
  | { readonly ok: true; readonly contacts: ReadonlyArray<DriveContact> }
  | { readonly ok: false; readonly reason: 'failed' }

export type DriveCloudState = 'available' | 'trashed' | 'missing' | 'unknown'

export type DriveCloudStatus = {
  readonly fileId: string
  readonly state: DriveCloudState
  readonly name: string | null
  readonly modifiedAt: string | null
  readonly modifiedBy: string | null
  readonly shared: boolean
}

export type DriveHistoryResult =
  | { readonly ok: true; readonly history: DriveHistory }
  | { readonly ok: false; readonly reason: 'failed' }

export type DriveCloudStatusRequest = {
  readonly fileIds: ReadonlyArray<string>
}

export type DriveCloudStatusResult =
  | { readonly ok: true; readonly statuses: ReadonlyArray<DriveCloudStatus> }
  | { readonly ok: false; readonly reason: 'not-configured' | 'auth-required' | 'failed' }
