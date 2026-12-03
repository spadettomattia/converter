import type { EmlFileEntry, EmlParseResult, ExportRequest, ExportResult } from './ipc'

export interface RendererApi {
  parseEmlFiles(files: ReadonlyArray<EmlFileEntry>): Promise<EmlParseResult[]>
  openEmlDialog(): Promise<EmlParseResult[]>
  removeEmail(emailId: string): Promise<void>
  exportDocument(request: ExportRequest): Promise<ExportResult>
}
