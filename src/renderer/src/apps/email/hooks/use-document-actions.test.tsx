import { act, renderHook } from '@testing-library/react'

import {
  buildExportRequest,
  useDocumentActions
} from '@renderer/apps/email/hooks/use-document-actions'
import { buildEditorContent } from '@renderer/lib/editor-content'
import { isReady, type ReadyFile } from '@renderer/state/app-state'
import { installMockApi } from '@renderer/test/mock-api'
import { readyFile, stateFor } from '@renderer/test/screen-harness'

function file(): ReadyFile {
  const candidate = readyFile()
  if (!isReady(candidate)) {
    throw new Error('not ready')
  }
  return candidate
}

const PREFERENCES = {
  format: 'docx',
  includeAttachments: false,
  defaultTemplateId: null,
  fillEmailWidth: null,
  theme: 'system'
} as const

describe('buildExportRequest', () => {
  it('uses the saved preferences and the original content when there is no draft', async () => {
    const state = stateFor({ shared: { preferences: PREFERENCES } })

    expect(await buildExportRequest(file(), state)).toEqual({
      emailId: 'id-a',
      format: 'docx',
      content: buildEditorContent(file().document),
      includeAttachments: false
    })
  })

  it('uses the draft when the text was edited', async () => {
    const draft = { type: 'doc', content: [] }
    const state = stateFor({ email: { drafts: { k1: draft } } })

    expect((await buildExportRequest(file(), state)).content).toBe(draft)
  })
})

describe('useDocumentActions', () => {
  it('saves the document and reports the file name', async () => {
    const api = installMockApi()
    const onSuccess = vi.fn()
    const { result } = renderHook(() => useDocumentActions(stateFor(), onSuccess))

    await act(() => result.current.run('save', file()))

    expect(api.exportDocument).toHaveBeenCalledWith(expect.objectContaining({ format: 'pdf' }))
    expect(onSuccess).toHaveBeenCalledWith({
      kind: 'saved',
      fileName: 'documento.pdf',
      attachments: { saved: 0, failed: [] }
    })
    expect(result.current.error).toBeNull()
  })

  it('ignores a cancelled save', async () => {
    const api = installMockApi()
    api.exportDocument.mockResolvedValue({ ok: false, reason: 'cancelled' })
    const onSuccess = vi.fn()
    const { result } = renderHook(() => useDocumentActions(stateFor(), onSuccess))

    await act(() => result.current.run('save', file()))

    expect(onSuccess).not.toHaveBeenCalled()
    expect(result.current.error).toBeNull()
  })

  it('explains that .doc needs Word or LibreOffice', async () => {
    const api = installMockApi()
    api.exportDocument.mockResolvedValue({ ok: false, reason: 'doc-unavailable' })
    const { result } = renderHook(() => useDocumentActions(stateFor(), vi.fn()))

    await act(() => result.current.run('save', file()))

    expect(result.current.error).toEqual({
      kind: 'save',
      message: expect.stringContaining('Microsoft Word')
    })
  })

  it('shows a generic error when the call rejects', async () => {
    const api = installMockApi()
    api.exportDocument.mockRejectedValue(new Error('ipc'))
    const { result } = renderHook(() => useDocumentActions(stateFor(), vi.fn()))

    await act(() => result.current.run('save', file()))

    expect(result.current.error).toEqual({
      kind: 'save',
      message: 'Qualcosa non ha funzionato. Riprova.'
    })
    expect(result.current.pending).toBeNull()
  })
})
