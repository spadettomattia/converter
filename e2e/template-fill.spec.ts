import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { PDFDocument } from 'pdf-lib'

import type { RendererApi } from '../src/shared/api'

const MAIN_ENTRY = resolve(__dirname, '../out/main/index.js')
const FIXTURE_PATH = resolve(
  __dirname,
  '../src/main/services/__fixtures__/multipart-inline-attachment.eml'
)
const FIXTURE_NAME = 'multipart-inline-attachment.eml'
const FIELD_ID = 'capo-servizio'
const HEAD_OF_SERVICE = 'Rossi Marco'
const A4: [number, number] = [595, 842]

let app: ElectronApplication
let workDir: string

async function syntheticFormPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const page = doc.addPage(A4)
  doc
    .getForm()
    .createTextField('dati.capo_servizio')
    .addToPage(page, { x: 100, y: 700, width: 300, height: 20, borderWidth: 0 })
  return doc.save()
}

async function pdfText(bytes: Uint8Array): Promise<string> {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const fonts = `${dirname(require.resolve('pdfjs-dist/package.json')).replaceAll('\\', '/')}/standard_fonts/`
  const task = getDocument({ data: bytes, standardFontDataUrl: fonts })
  try {
    const content = await (await (await task.promise).getPage(1)).getTextContent()
    return content.items.map((item) => ('str' in item ? item.str : '')).join(' ')
  } finally {
    await task.destroy()
  }
}

test.beforeEach(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'eml-e2e-template-'))
  const env = { ...process.env }
  delete env.ELECTRON_RENDERER_URL
  delete env.ELECTRON_RUN_AS_NODE
  app = await electron.launch({
    args: [MAIN_ENTRY, `--user-data-dir=${join(workDir, 'user')}`],
    env: env as Record<string, string>
  })
})

test.afterEach(async () => {
  await app.close()
  await rm(workDir, { recursive: true, force: true })
})

test('creates a template from a PDF and fills it from an email', async () => {
  const templatePath = join(workDir, 'modulo.pdf')
  await writeFile(templatePath, await syntheticFormPdf())
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filePath] })
  }, templatePath)
  const page = await app.firstWindow()

  await page.getByTestId('home-templates-go').click()
  await page.getByTestId('templates-import').click()
  await page.getByRole('button', { name: "Torna all'elenco dei modelli" }).click()
  await expect(page.getByText('1 campo')).toBeVisible()

  await page.getByTestId('nav-email').click()
  const fixtureBytes = Array.from(await readFile(FIXTURE_PATH))
  await page.getByTestId('drop-zone').waitFor()
  await page.evaluate(
    ({ bytes, name }) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([new Uint8Array(bytes)], name, { type: 'message/rfc822' }))
      document
        .querySelector('[data-testid="drop-zone"]')
        ?.dispatchEvent(
          new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true })
        )
    },
    { bytes: fixtureBytes, name: FIXTURE_NAME }
  )
  const row = page.locator('[data-testid^="file-row-"][data-status]')
  await row.getByRole('button', { name: 'Metti su Drive' }).click()
  await expect(page.getByTestId('upload-choice-fill')).toHaveAttribute('aria-checked', 'true')
  await page.getByTestId('upload-choice-continue').click()

  const field = page.getByTestId(`fill-field-${FIELD_ID}`)
  await field.fill(HEAD_OF_SERVICE)
  await expect(page.getByTestId('fill-preview-page-0')).toBeVisible()

  const filled = await page.evaluate(
    async ({ fieldId, value }) => {
      const { api } = window as unknown as { api: RendererApi }
      const list = await api.listTemplates()
      const id = list.ok ? list.templates[0].id : ''
      const result = await api.fillTemplate({ id, values: { [fieldId]: value } })
      return result.ok ? Array.from(result.pdf) : []
    },
    { fieldId: FIELD_ID, value: await field.inputValue() }
  )

  expect(await pdfText(new Uint8Array(filled))).toContain(HEAD_OF_SERVICE)
})
