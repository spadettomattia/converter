import {
  _electron as electron,
  type ElectronApplication,
  type Locator,
  type Page
} from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { PDFDocument } from 'pdf-lib'

const MAIN_ENTRY = resolve(__dirname, '../../out/main/index.js')
const A4: [number, number] = [595, 842]

export const EML_FIXTURE_PATH = resolve(
  __dirname,
  '../../src/main/services/__fixtures__/multipart-inline-attachment.eml'
)
export const EML_FIXTURE_NAME = 'multipart-inline-attachment.eml'
export const EML_FIXTURE_SUBJECT = 'Report mensile'

export async function launchApp(workDir: string): Promise<ElectronApplication> {
  const env = { ...process.env }
  delete env.ELECTRON_RENDERER_URL
  delete env.ELECTRON_RUN_AS_NODE
  return electron.launch({
    args: [MAIN_ENTRY, `--user-data-dir=${join(workDir, 'user')}`],
    env: env as Record<string, string>
  })
}

export async function dropEml(page: Page): Promise<void> {
  const bytes = Array.from(await readFile(EML_FIXTURE_PATH))
  await page.getByTestId('drop-zone').waitFor()
  await page.evaluate(
    ({ data, name }) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([new Uint8Array(data)], name, { type: 'message/rfc822' }))
      document
        .querySelector('[data-testid="drop-zone"]')
        ?.dispatchEvent(
          new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true })
        )
    },
    { data: bytes, name: EML_FIXTURE_NAME }
  )
}

export async function syntheticFormPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const page = doc.addPage(A4)
  doc
    .getForm()
    .createTextField('dati.capo_servizio')
    .addToPage(page, { x: 100, y: 700, width: 300, height: 20, borderWidth: 0 })
  return doc.save()
}

export async function stubOpenDialog(app: ElectronApplication, filePath: string): Promise<void> {
  await app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })
  }, filePath)
}

export const FAKE_DRIVE = {
  folderId: 'folder-clienti',
  folderName: 'Clienti',
  fileId: 'file-verbale',
  fileName: 'verbale.pdf',
  uploadedId: 'file-uploaded'
} as const

export async function stubDrive(app: ElectronApplication, documentPdf: Uint8Array): Promise<void> {
  await app.evaluate(
    ({ ipcMain }, { drive, pdf }) => {
      const access = {
        people: [],
        anyoneWithLink: false,
        canShare: true,
        canTrash: true,
        canRename: true
      }
      const folder = {
        id: drive.folderId,
        name: drive.folderName,
        ownerName: null,
        ownedByMe: true,
        canAddChildren: true,
        lastUsedAt: null,
        modifiedTime: null,
        access
      }
      const file = {
        id: drive.fileId,
        name: drive.fileName,
        mimeType: 'application/pdf',
        modifiedTime: null,
        ownedByMe: true,
        shared: false,
        access
      }
      const uploaded = {
        ok: true,
        fileName: 'documento.pdf',
        fileId: drive.uploadedId,
        folderName: drive.folderName,
        folderId: drive.folderId,
        attachments: { uploaded: 0, failed: [] }
      }
      const handlers: Record<string, Parameters<typeof ipcMain.handle>[1]> = {
        'drive:status': () => ({ configured: true, connected: true }),
        'drive:list-folders': (
          _event: unknown,
          request: { parentId?: string; section?: string }
        ) =>
          request.parentId === drive.folderId
            ? { ok: true, folders: [], files: [file] }
            : { ok: true, folders: request.section === 'mine' ? [folder] : [], files: [] },
        'drive:upload': () => uploaded,
        'drive:upload-form': () => ({ ...uploaded, fileName: 'modulo.pdf' }),
        'drive:sharing': () => ({
          ok: true,
          sharing: {
            fileId: drive.folderId,
            name: drive.folderName,
            isFolder: true,
            canShare: true,
            permissions: []
          }
        }),
        'drive:contacts': () => ({ ok: true, contacts: [] }),
        'drive:read-document': () => ({
          ok: true,
          document: {
            fileId: drive.fileId,
            name: drive.fileName,
            folder: { id: drive.folderId, name: drive.folderName },
            email: null,
            content: { kind: 'pdf', data: new Uint8Array(pdf) }
          }
        })
      }
      for (const [channel, handler] of Object.entries(handlers)) {
        ipcMain.removeHandler(channel)
        ipcMain.handle(channel, handler)
      }
    },
    { drive: FAKE_DRIVE, pdf: Array.from(documentPdf) }
  )
}

// The system moves the window from drag areas whatever is painted above them, and Playwright
// clicks skip that step: the last element in document order with an app-region decides.
export async function isInDragArea(target: Locator): Promise<boolean> {
  return target.evaluate((element) => {
    const { left, top, width, height } = element.getBoundingClientRect()
    const x = left + width / 2
    const y = top + height / 2
    const regions = [...document.querySelectorAll('*')].flatMap((candidate) => {
      const region = getComputedStyle(candidate).getPropertyValue('-webkit-app-region')
      const box = candidate.getBoundingClientRect()
      const covers = x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
      return covers && (region === 'drag' || region === 'no-drag') ? [region] : []
    })
    return regions.at(-1) === 'drag'
  })
}
