import type {
  DriveOpenFileRequest,
  DrivePickFolderResult,
  DriveStatus,
  DriveUploadResult,
  EmailDraftResult,
  EmlFileEntry,
  EmlParseResult,
  ExportRequest,
  ExportResult
} from './ipc'

export interface RendererApi {
  parseEmlFiles(files: ReadonlyArray<EmlFileEntry>): Promise<EmlParseResult[]>
  openEmlDialog(): Promise<EmlParseResult[]>
  removeEmail(emailId: string): Promise<void>
  exportDocument(request: ExportRequest): Promise<ExportResult>
  createEmailDraft(request: ExportRequest): Promise<EmailDraftResult>
  getDriveStatus(): Promise<DriveStatus>
  uploadToDrive(request: ExportRequest): Promise<DriveUploadResult>
  pickDriveFolder(): Promise<DrivePickFolderResult>
  cancelDriveAuth(): Promise<void>
  disconnectDrive(): Promise<void>
  openDriveFile(request: DriveOpenFileRequest): Promise<void>
}
