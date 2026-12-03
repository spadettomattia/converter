import type { EmlFileEntry, EmlParseResult } from './ipc'

export interface RendererApi {
  parseEmlFiles(files: ReadonlyArray<EmlFileEntry>): Promise<EmlParseResult[]>
  openEmlDialog(): Promise<EmlParseResult[]>
  removeEmail(emailId: string): Promise<void>
}
