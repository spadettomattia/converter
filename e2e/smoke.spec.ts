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

test('adds an eml, edits it and saves a PDF', async () => {
  const savePath = join(outputDir, SAVED_FILE_NAME)
  const fixtureBytes = Array.from(await readFile(FIXTURE_PATH))
  const page = await app.firstWindow()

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
  await row.getByRole('button', { name: /Converti/ }).click()

  await expect(page.getByTestId('editor-content')).toContainText(FIXTURE_SUBJECT)
  await page.getByRole('button', { name: /Avanti: salva o invia/ }).click()

  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath })
  }, savePath)

  await expect(
    page
      .getByTestId('drive-connect')
      .or(page.getByTestId('drive-new-folder'))
      .or(page.getByTestId('action-drive'))
  ).toBeVisible()
  const otherChoices = page.getByTestId('toggle-more')
  if (await otherChoices.isVisible()) {
    await otherChoices.click()
  }
  await page.getByTestId('action-save').click()
  await expect(page.getByTestId('done-view')).toContainText('Fatto! Il documento è salvato')
  await expect(page.getByTestId('done-file-name')).toHaveText(SAVED_FILE_NAME)

  const saved = await readFile(savePath)
  expect(saved.subarray(0, PDF_MAGIC.length).toString('latin1')).toBe(PDF_MAGIC)

  await expect(page.getByTestId('done-attachments')).toContainText('Salvato insieme a 1 allegato')
  const attachment = await readFile(join(outputDir, ATTACHMENT_FILE_NAME))
  expect(attachment.length).toBeGreaterThan(0)
})
