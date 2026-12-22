import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  dropEml,
  EML_FIXTURE_SUBJECT,
  FAKE_DRIVE,
  isInDragArea,
  launchApp,
  stubDrive,
  stubOpenDialog,
  syntheticFormPdf
} from './support/electron-app'

let app: ElectronApplication
let workDir: string
let page: Page

test.beforeEach(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'eml-e2e-suite-'))
  app = await launchApp(workDir)
  page = await app.firstWindow()
  await stubDrive(app, await syntheticFormPdf())
})

test.afterEach(async () => {
  await app.close()
  await rm(workDir, { recursive: true, force: true })
})

async function importTemplate(): Promise<void> {
  const templatePath = join(workDir, 'modulo.pdf')
  await writeFile(templatePath, await syntheticFormPdf())
  await stubOpenDialog(app, templatePath)
  await page.getByTestId('templates-import').click()
  await expect(page.getByTestId('steps-list')).toBeVisible()
}

async function openClientiOnDrive(): Promise<void> {
  await page.getByTestId(`explorer-folder-${FAKE_DRIVE.folderId}`).click()
  await expect(page.getByTestId('explorer-header')).toContainText(FAKE_DRIVE.folderName)
}

test('I7: the start screen opens each app and counts the ready templates', async () => {
  await page.getByTestId('home-templates-go').click()
  await importTemplate()
  await page.getByTestId('steps-list').click()

  await page.getByTestId('nav-home').click()
  await expect(page.getByTestId('home-templates')).toContainText('1 modello pronto')

  await page.getByTestId('home-email-go').click()
  await expect(page.getByTestId('drop-zone')).toBeVisible()

  await page.getByTestId('nav-home').click()
  await page.getByTestId('home-drive-go').click()
  await expect(page.getByTestId('drive-explorer')).toBeVisible()
  await expect(page.getByTestId(`explorer-folder-${FAKE_DRIVE.folderId}`)).toBeVisible()
})

test('I1 and I2: an email goes on Drive and the done screen opens its folder on Drive', async () => {
  await page.getByTestId('home-email-go').click()
  await dropEml(page)
  const row = page.locator('[data-testid^="file-row-"][data-status]')
  await expect(row).toContainText(EML_FIXTURE_SUBJECT)

  await row.getByRole('button', { name: 'Metti su Drive' }).click()
  await expect(page.locator('[data-testid^="upload-choice-fill"]')).toHaveCount(0)
  await page.getByTestId('upload-choice-folder').click()
  await page.getByTestId('upload-choice-continue').click()

  await openClientiOnDrive()
  await page.getByTestId('folder-upload').click()
  await page.getByTestId('upload-confirm-yes').click()

  await expect(page.getByTestId('done-sentence')).toContainText(FAKE_DRIVE.folderName)
  await page.getByRole('button', { name: 'Vai alla cartella' }).click()

  await expect(page.getByTestId('nav-drive')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('explorer-header')).toContainText(FAKE_DRIVE.folderName)
  await expect(page.getByTestId(`explorer-file-${FAKE_DRIVE.fileId}`)).toBeVisible()
})

test('I6: importing a template opens its editor and going back lists it', async () => {
  await page.getByTestId('home-templates-go').click()
  await importTemplate()

  await page.getByTestId('steps-list').click()

  await expect(page.getByText('1 campo')).toBeVisible()
  await expect(page.locator('[data-testid^="template-row-"]')).toHaveCount(1)
})

test('I4: a PDF on Drive fills a form and uploads it starting from its folder', async () => {
  await page.getByTestId('home-templates-go').click()
  await importTemplate()
  await page.getByTestId('steps-list').click()

  await page.getByTestId('nav-drive').click()
  await openClientiOnDrive()
  await page.getByTestId(`explorer-fill-${FAKE_DRIVE.fileId}`).click()

  await expect(page.getByTestId('fill-next')).toBeEnabled()
  await page.getByTestId('fill-next').click()

  await expect(page.getByTestId('explorer-header')).toContainText(FAKE_DRIVE.folderName)
  await page.getByTestId('folder-upload').click()
  await page.getByTestId('upload-confirm-yes').click()

  await expect(page.getByTestId('nav-drive')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('drive-explorer')).toBeVisible()
  await expect(page.getByTestId('explorer-header')).toContainText(FAKE_DRIVE.folderName)
})

test('I5: filling from Drive without templates leads to the templates', async () => {
  await page.getByTestId('home-drive-go').click()
  await openClientiOnDrive()
  await page.getByTestId(`explorer-fill-${FAKE_DRIVE.fileId}`).click()

  await page.getByTestId('template-choice-open-templates').click()

  await expect(page.getByTestId('nav-templates')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('templates-import')).toBeVisible()
})

test('goes back across apps with the labelled back button and through each app history', async () => {
  await page.getByTestId('home-templates-go').click()
  await importTemplate()
  await expect(page.getByTestId('steps-list')).toHaveAttribute('aria-label', /modelli/i)
  await page.getByTestId('steps-list').click()

  await page.getByTestId('nav-drive').click()
  await openClientiOnDrive()
  await page.getByTestId(`explorer-fill-${FAKE_DRIVE.fileId}`).click()
  await expect(page.getByTestId('nav-templates')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('steps-list')).toHaveAttribute('aria-label', /drive/i)

  await page.getByTestId('steps-list').click()

  await expect(page.getByTestId('nav-drive')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('explorer-header')).toContainText(FAKE_DRIVE.folderName)

  await page.getByTestId('nav-templates').click()
  await expect(page.getByTestId('templates-import')).toBeVisible()
  await page.keyboard.press('Alt+ArrowRight')
  await expect(page.getByTestId('nav-templates')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('templates-import')).toBeVisible()
  await expect(page.getByTestId('nav-forward')).toHaveCount(0)
})

test('the close button of a Drive document stays out of the window drag area', async () => {
  await page.getByTestId('nav-drive').click()
  await openClientiOnDrive()
  await page.getByTestId(`explorer-file-${FAKE_DRIVE.fileId}`).click()
  const close = page.getByTestId('document-frame-close')
  await expect(close).toBeVisible()

  expect(await isInDragArea(close)).toBe(false)
})
