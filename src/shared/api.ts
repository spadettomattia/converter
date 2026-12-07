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
  DriveSharingChange,
  DriveSharingRequest,
  DriveSharingResult,
  DriveStatus,
  DriveTrashRequest,
  DriveTrashResult,
  DriveUploadRequest,
  DriveUploadResult,
  EmailDraftResult,
  EmlFileEntry,
  EmlFolderListing,
  EmlParseResult,
  ExportRequest,
  ExportResult,
  OpenAttachmentRequest,
  OpenAttachmentResult
} from './ipc'
import type { UpdateReadyInfo, UpdateState } from './update'

export interface RendererApi {
  parseEmlFiles(files: ReadonlyArray<EmlFileEntry>): Promise<EmlParseResult[]>
  openEmlDialog(): Promise<EmlParseResult[]>
  listEmlFolder(): Promise<EmlFolderListing>
  chooseEmlFolder(): Promise<EmlFolderListing | null>
  useDownloadsFolder(): Promise<EmlFolderListing>
  openListedEml(entryId: string): Promise<EmlParseResult>
  removeEmail(emailId: string): Promise<void>
  exportDocument(request: ExportRequest): Promise<ExportResult>
  createEmailDraft(request: ExportRequest): Promise<EmailDraftResult>
  getDriveStatus(): Promise<DriveStatus>
  uploadToDrive(request: DriveUploadRequest): Promise<DriveUploadResult>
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
  getDriveHistory(): Promise<DriveHistoryResult>
  getDriveCloudStatus(request: DriveCloudStatusRequest): Promise<DriveCloudStatusResult>
  openAttachment(request: OpenAttachmentRequest): Promise<OpenAttachmentResult>
  getUpdateState(): Promise<UpdateState>
  installUpdate(): Promise<void>
  onUpdateReady(listener: (info: UpdateReadyInfo) => void): () => void
}
