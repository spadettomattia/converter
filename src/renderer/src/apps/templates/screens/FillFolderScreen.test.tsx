import { fireEvent, screen, waitFor } from '@testing-library/react'

import type { TemplateDefinition } from '@shared/template'

import { FillFolderScreen } from '@renderer/apps/templates/screens/FillFolderScreen'
import { currentDriveFolder, driveFillKey } from '@renderer/state/app-state'
import { installMockApi, type MockApi } from '@renderer/test/mock-api'
import { renderScreen, stateFor, templatesAt } from '@renderer/test/screen-harness'

vi.mock('@renderer/lib/pdf-render', () => ({
  loadPdf: vi.fn(() => ({ document: new Promise(() => undefined), destroy: vi.fn() }))
}))

const ODS_ID = '11111111-1111-4111-8111-111111111111'
const DOCUMENT_ID = 'doc_12345678'
const FOLDER = { id: 'folder_12345678', name: 'Segnalazioni' }

const ODS: TemplateDefinition = {
  schemaVersion: 1,
  id: ODS_ID,
  name: 'Ordine di Servizio',
  pages: [{ width: 595, height: 842, originX: 0, originY: 0, rotation: 0 }],
  fields: [
    {
      id: 'numero',
      label: 'Numero',
      type: 'text',
      page: 0,
      rect: { x: 0, y: 0, width: 100, height: 20 },
      fontSize: 11,
      minFontSize: 7,
      align: 'left',
      required: false
    }
  ],
  fileNamePattern: 'ODS {campo:numero}',
  createdAt: '2026-12-10T10:00:00.000Z',
  updatedAt: '2026-12-10T10:00:00.000Z'
}

function setup(): MockApi {
  const api = installMockApi({
    getTemplate: vi.fn().mockResolvedValue({ ok: true, template: ODS, pdf: new Uint8Array([1]) }),
    uploadFormToDrive: vi.fn().mockResolvedValue({
      ok: true,
      fileName: 'ODS 7.pdf',
      fileId: 'form_12345678',
      folderName: FOLDER.name,
      folderId: FOLDER.id,
      attachments: { uploaded: 0, failed: [] }
    })
  })
  api.getDriveStatus.mockResolvedValue({ configured: true, connected: true })
  return api
}

function folderState(fileName?: string): ReturnType<typeof stateFor> {
  return stateFor({
    shell: { active: 'templates' },
    templates: {
      nav: templatesAt({ screen: 'fill' }, { screen: 'fill-folder' }),
      driveFill: {
        fileId: DOCUMENT_ID,
        name: 'Segnalazione.pdf',
        folder: FOLDER,
        templateId: ODS_ID
      }
    },
    shared: {
      fills: {
        [driveFillKey(DOCUMENT_ID)]: {
          templateId: ODS_ID,
          values: { numero: '7' },
          ...(fileName && { fileName })
        }
      }
    }
  })
}

describe('FillFolderScreen', () => {
  it('opens the folder of the document and uploads only the filled form there', async () => {
    const api = setup()
    const { getState } = renderScreen(FillFolderScreen, folderState())

    expect(await screen.findByTestId('form-file-name')).toHaveValue('ODS 7')
    await waitFor(() => expect(api.listDriveFolders).toHaveBeenCalledWith({ parentId: FOLDER.id }))
    fireEvent.click(await screen.findByRole('button', { name: /Mettilo in «Segnalazioni»/ }))
    expect(await screen.findByTestId('upload-confirm-dialog')).toHaveTextContent(
      'Sei sicuro di voler inserire «ODS 7.pdf» nella cartella «Segnalazioni»?'
    )
    fireEvent.click(screen.getByTestId('upload-confirm-yes'))

    await waitFor(() => expect(getState().templates.driveFill).toBeNull())
    expect(api.uploadFormToDrive).toHaveBeenCalledWith({
      folderId: FOLDER.id,
      form: { id: ODS_ID, values: { numero: '7' } }
    })
    expect(getState().shell.active).toBe('drive')
    expect(currentDriveFolder(getState())).toEqual(FOLDER)
    expect(getState().drive.highlightedFileId).toBe('form_12345678')
  })

  it('sends the file name written by the user', async () => {
    const api = setup()
    renderScreen(FillFolderScreen, folderState('Ordine Rossi'))

    fireEvent.click(await screen.findByRole('button', { name: /Mettilo in «Segnalazioni»/ }))
    fireEvent.click(await screen.findByTestId('upload-confirm-yes'))

    await waitFor(() =>
      expect(api.uploadFormToDrive).toHaveBeenCalledWith(
        expect.objectContaining({ fileName: 'Ordine Rossi' })
      )
    )
  })

  it('says why the upload failed and stays on the step', async () => {
    const api = setup()
    api.uploadFormToDrive.mockResolvedValue({ ok: false, reason: 'access-denied' })
    const { getState } = renderScreen(FillFolderScreen, folderState())

    fireEvent.click(await screen.findByRole('button', { name: /Mettilo in «Segnalazioni»/ }))
    fireEvent.click(await screen.findByTestId('upload-confirm-yes'))

    expect(await screen.findByTestId('upload-error')).toHaveTextContent(
      'Non hai il permesso di salvare in questa cartella.'
    )
    expect(getState().templates.nav.current.route.screen).toBe('fill-folder')
  })

  it('goes back to the form without losing what was written', async () => {
    setup()
    const { getState } = renderScreen(FillFolderScreen, folderState())

    fireEvent.click(await screen.findByRole('button', { name: 'Torna al modulo' }))

    await waitFor(() => expect(getState().templates.nav.current.route.screen).toBe('fill'))
    expect(getState().shared.fills[driveFillKey(DOCUMENT_ID)]?.values).toEqual({ numero: '7' })
  })
})
