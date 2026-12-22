import type { ThemeMode } from './theme'
import type { ActivityListRequest, ActivityListResult } from './activity'
import type {
  DriveAttachmentsRequest,
  DriveAttachmentsResult,
  DriveConnectResult,
  DriveCreateFolderRequest,
  DriveCreateFolderResult,
  DriveFolderListRequest,
  DriveFolderListResult,
  DriveOpenFileRequest,
  DrivePickFolderResult,
  DriveCloudStatusRequest,
  DriveCloudStatusResult,
  DriveHistoryResult,
  DriveContactsResult,
  DriveSharingChange,
  DriveSharingRequest,
  DriveSharingResult,
  DriveStatus,
  DriveRenameRequest,
  DriveDocumentRequest,
  DriveDocumentResult,
  DriveRenameResult,
  DriveTrashRequest,
  DriveTrashResult,
  DriveFormUploadRequest,
  DriveUploadRequest,
  DriveUploadResult,
  EmlFileEntry,
  EmlFolderListing,
  EmlParseResult,
  ExportRequest,
  ExportResult,
  OpenAttachmentRequest,
  OpenAttachmentResult
} from './ipc'
import type {
  MailAccountInput,
  MailboxConnectResult,
  MailboxContactsResult,
  MailboxFoldersResult,
  MailboxListRequest,
  MailboxListResult,
  MailboxSelectFolderRequest,
  MailboxStatus
} from './mailbox'
import type {
  TemplateFillRequest,
  TemplateNumberResult,
  TemplateGetResult,
  TemplateFileRequest,
  TemplateIdRequest,
  TemplateImportResult,
  TemplateListResult,
  TemplatePreviewResult,
  TemplateRemoveResult,
  TemplateSaveRequest,
  TemplateSaveResult
} from './template'
import type { UpdateDownloadResult, UpdateReadyInfo, UpdateState } from './update'

export interface RendererApi {
  parseEmlFiles(files: ReadonlyArray<EmlFileEntry>): Promise<EmlParseResult[]>
  openEmlDialog(): Promise<EmlParseResult[]>
  listEmlFolder(): Promise<EmlFolderListing>
  chooseEmlFolder(): Promise<EmlFolderListing | null>
  useDownloadsFolder(): Promise<EmlFolderListing>
  openListedEml(entryId: string): Promise<EmlParseResult>
  removeEmail(emailId: string): Promise<void>
  exportDocument(request: ExportRequest): Promise<ExportResult>
  getDriveStatus(): Promise<DriveStatus>
  uploadToDrive(request: DriveUploadRequest): Promise<DriveUploadResult>
  uploadFormToDrive(request: DriveFormUploadRequest): Promise<DriveUploadResult>
  connectDrive(): Promise<DriveConnectResult>
  listDriveFolders(request: DriveFolderListRequest): Promise<DriveFolderListResult>
  pickDriveFolder(): Promise<DrivePickFolderResult>
  createDriveFolder(request: DriveCreateFolderRequest): Promise<DriveCreateFolderResult>
  cancelDriveAuth(): Promise<void>
  disconnectDrive(): Promise<void>
  openDriveFile(request: DriveOpenFileRequest): Promise<void>
  uploadAttachmentsToDrive(request: DriveAttachmentsRequest): Promise<DriveAttachmentsResult>
  getDriveSharing(request: DriveSharingRequest): Promise<DriveSharingResult>
  changeDriveSharing(change: DriveSharingChange): Promise<DriveSharingResult>
  trashDriveItem(request: DriveTrashRequest): Promise<DriveTrashResult>
  renameDriveItem(request: DriveRenameRequest): Promise<DriveRenameResult>
  readDriveDocument(request: DriveDocumentRequest): Promise<DriveDocumentResult>
  getDriveHistory(): Promise<DriveHistoryResult>
  getDriveContacts(): Promise<DriveContactsResult>
  getDriveCloudStatus(request: DriveCloudStatusRequest): Promise<DriveCloudStatusResult>
  openAttachment(request: OpenAttachmentRequest): Promise<OpenAttachmentResult>
  getMailboxStatus(): Promise<MailboxStatus>
  connectMailbox(input: MailAccountInput): Promise<MailboxConnectResult>
  disconnectMailbox(): Promise<void>
  listMailboxFolders(): Promise<MailboxFoldersResult>
  selectMailboxFolder(request: MailboxSelectFolderRequest): Promise<MailboxConnectResult>
  listMailbox(request: MailboxListRequest): Promise<MailboxListResult>
  openMailboxMessage(entryId: string): Promise<EmlParseResult>
  getMailboxContacts(): Promise<MailboxContactsResult>
  getUpdateState(): Promise<UpdateState>
  downloadUpdate(): Promise<UpdateDownloadResult>
  installUpdate(): Promise<void>
  listTemplates(): Promise<TemplateListResult>
  importTemplate(): Promise<TemplateImportResult>
  importTemplateFile(request: TemplateFileRequest): Promise<TemplateImportResult>
  getTemplate(request: TemplateIdRequest): Promise<TemplateGetResult>
  saveTemplate(request: TemplateSaveRequest): Promise<TemplateSaveResult>
  removeTemplate(request: TemplateIdRequest): Promise<TemplateRemoveResult>
  previewTemplate(request: TemplateSaveRequest): Promise<TemplatePreviewResult>
  duplicateTemplate(request: TemplateIdRequest): Promise<TemplateSaveResult>
  fillTemplate(request: TemplateFillRequest): Promise<TemplatePreviewResult>
  proposeTemplateNumber(request: TemplateIdRequest): Promise<TemplateNumberResult>
  listActivity(request?: ActivityListRequest): Promise<ActivityListResult>
  clearActivity(): Promise<void>
  setTheme(mode: ThemeMode): Promise<void>
  dimTitleBar(dimmed: boolean): Promise<void>
  onUpdateProgress(listener: (fraction: number) => void): () => void
  onUpdateReady(listener: (info: UpdateReadyInfo) => void): () => void
}
