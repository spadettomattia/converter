import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const MAIN_ENTRY = resolve(__dirname, '../out/main/index.js')
const FIXTURE_PATH = resolve(
  __dirname,
  '../src/main/services/__fixtures__/multipart-inline-attachment.eml'
)
const FIXTURE_NAME = 'multipart-inline-attachment.eml'
const FIXTURE_SUBJECT = 'Report mensile'
const PDF_MAGIC = '%PDF'
const SAVED_FILE_NAME = 'smoke-output.pdf'
const ATTACHMENT_FILE_NAME = 'report.pdf'

let app: ElectronApplication
let userDataDir: string
let outputDir: string

test.beforeEach(async () => {
  userDataDir = await mkdtemp(join(tmpdir(), 'eml-e2e-user-'))
  outputDir = await mkdtemp(join(tmpdir(), 'eml-e2e-out-'))
  const env = { ...process.env }
  delete env.ELECTRON_RENDERER_URL
  delete env.ELECTRON_RUN_AS_NODE
  app = await electron.launch({
    args: [MAIN_ENTRY, `--user-data-dir=${userDataDir}`],
    env: env as Record<string, string>
  })
})

test.afterEach(async () => {
  await app.close()
  await Promise.all([
    rm(userDataDir, { recursive: true, force: true }),
    rm(outputDir, { recursive: true, force: true })
  ])
})

test('adds an eml from the email section and saves it as a PDF', async () => {
  const savePath = join(outputDir, SAVED_FILE_NAME)
  const fixtureBytes = Array.from(await readFile(FIXTURE_PATH))
  const page = await app.firstWindow()

  await page.getByTestId('home-email-go').click()
  await page.getByTestId('drop-zone').waitFor()
  await page.evaluate(
    ({ bytes, name }) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([new Uint8Array(bytes)], name, { type: 'message/rfc822' }))
      const zone = document.querySelector('[data-testid="drop-zone"]')
      zone?.dispatchEvent(
        new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true })
      )
    },
    { bytes: fixtureBytes, name: FIXTURE_NAME }
  )
  const row = page.locator('[data-testid^="file-row-"]')
  await expect(row).toContainText(FIXTURE_SUBJECT)

  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath })
  }, savePath)

  await row.getByRole('button', { name: 'Altre azioni' }).click()
  await page.getByRole('button', { name: 'Salva sul computer' }).click()
  await expect(page.getByTestId('action-result')).toContainText(`Salvato: ${SAVED_FILE_NAME}`)

  const saved = await readFile(savePath)
  expect(saved.subarray(0, PDF_MAGIC.length).toString('latin1')).toBe(PDF_MAGIC)

  const attachment = await readFile(join(outputDir, ATTACHMENT_FILE_NAME))
  expect(attachment.length).toBeGreaterThan(0)
})
