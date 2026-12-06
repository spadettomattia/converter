import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import type { AttachmentFile } from './attachment-files'
import {
  cleanupOldAttachments,
  openAttachmentFile,
  removeAttachmentsRoot,
  type OpenAttachmentDeps
} from './open-attachment'

const ROOT = join('C:', 'Temp', 'converti-attachments')
const NOW = 1_800_000_000_000
const ONE_HOUR = 60 * 60 * 1000
const BYTES = new Uint8Array([1, 2, 3])

function file(fileName: string, mimeType: string): AttachmentFile {
  return { id: 'att-0', fileName, mimeType, bytes: BYTES }
}

type Harness = {
  readonly deps: OpenAttachmentDeps
  readonly files: Map<string, Uint8Array>
  readonly openPath: ReturnType<typeof vi.fn>
  readonly logError: ReturnType<typeof vi.fn>
}

function harness(openPathResult = ''): Harness {
  const files = new Map<string, Uint8Array>()
  const openPath = vi.fn(async () => openPathResult)
  const logError = vi.fn()
  const deps: OpenAttachmentDeps = {
    attachmentsRoot: ROOT,
    newId: () => 'open-1',
    now: () => NOW,
    fs: {
      mkdir: vi.fn(async () => undefined),
      writeFile: vi.fn(async (path: string, data: Uint8Array) => {
        files.set(path, data)
      }),
      readdir: vi.fn(async () => []),
      stat: vi.fn(async () => ({ mtimeMs: NOW })),
      rm: vi.fn(async () => undefined)
    },
    openPath,
    logError
  }
  return { deps, files, openPath, logError }
}

const PDF_PATH = join(ROOT, 'open-1', 'fattura.pdf')

describe('openAttachmentFile', () => {
  it('writes the file into a fresh subfolder, marks it as from the internet and opens it', async () => {
    const { deps, files, openPath } = harness()

    const result = await openAttachmentFile(file('fattura.pdf', 'application/pdf'), deps)

    expect(result).toEqual({ ok: true })
    expect(deps.fs.mkdir).toHaveBeenCalledWith(join(ROOT, 'open-1'), { recursive: true })
    expect(files.get(PDF_PATH)).toEqual(BYTES)
    expect(Buffer.from(files.get(`${PDF_PATH}:Zone.Identifier`) as Uint8Array).toString()).toBe(
      '[ZoneTransfer]\r\nZoneId=3\r\n'
    )
    expect(openPath).toHaveBeenCalledWith(PDF_PATH)
  })

  it('marks the file before opening it', async () => {
    const { deps, openPath } = harness()

    await openAttachmentFile(file('fattura.pdf', 'application/pdf'), deps)

    const writes = vi.mocked(deps.fs.writeFile).mock.invocationCallOrder
    expect(writes[1]).toBeLessThan(openPath.mock.invocationCallOrder[0])
  })

  it('still opens the file when the mark cannot be written and logs it', async () => {
    const { deps, openPath, logError } = harness()
    vi.mocked(deps.fs.writeFile).mockImplementation(async (path: string) => {
      if (path.endsWith(':Zone.Identifier')) {
        throw new Error('EINVAL')
      }
    })

    const result = await openAttachmentFile(file('fattura.pdf', 'application/pdf'), deps)

    expect(result).toEqual({ ok: true })
    expect(openPath).toHaveBeenCalledWith(PDF_PATH)
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['setup.exe', 'application/x-msdownload'],
    ['run.bat', 'text/plain'],
    ['page.html', 'text/html'],
    ['a.pdf.exe', 'application/pdf'],
    ['fattura.pdf', 'application/x-msdownload'],
    ['link.lnk', 'application/pdf'],
    ['noext', 'application/pdf']
  ])('blocks %s (%s) without writing or opening anything', async (fileName, mimeType) => {
    const { deps, files, openPath } = harness()

    const result = await openAttachmentFile(file(fileName, mimeType), deps)

    expect(result).toEqual({ ok: false, reason: 'blocked' })
    expect(files.size).toBe(0)
    expect(deps.fs.mkdir).not.toHaveBeenCalled()
    expect(openPath).not.toHaveBeenCalled()
  })

  it('fails when the system cannot open the file', async () => {
    const { deps, logError } = harness('No application is associated')

    const result = await openAttachmentFile(file('fattura.pdf', 'application/pdf'), deps)

    expect(result).toEqual({ ok: false, reason: 'failed' })
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('fails when the file cannot be written', async () => {
    const { deps, openPath, logError } = harness()
    vi.mocked(deps.fs.writeFile).mockRejectedValueOnce(new Error('ENOSPC'))

    const result = await openAttachmentFile(file('fattura.pdf', 'application/pdf'), deps)

    expect(result).toEqual({ ok: false, reason: 'failed' })
    expect(openPath).not.toHaveBeenCalled()
    expect(logError).toHaveBeenCalledTimes(1)
  })
})

describe('cleanupOldAttachments', () => {
  it('removes only the folders older than one hour', async () => {
    const { deps } = harness()
    vi.mocked(deps.fs.readdir).mockResolvedValueOnce(['stale', 'recent'])
    vi.mocked(deps.fs.stat).mockImplementation(async (path: string) => ({
      mtimeMs: path.endsWith('stale') ? NOW - ONE_HOUR - 1 : NOW - 60_000
    }))

    await cleanupOldAttachments(deps)

    expect(deps.fs.rm).toHaveBeenCalledTimes(1)
    expect(deps.fs.rm).toHaveBeenCalledWith(join(ROOT, 'stale'), { recursive: true, force: true })
  })
})

describe('removeAttachmentsRoot', () => {
  it('removes the whole folder', async () => {
    const { deps } = harness()

    await removeAttachmentsRoot(deps)

    expect(deps.fs.rm).toHaveBeenCalledWith(ROOT, { recursive: true, force: true })
  })

  it('logs and survives a folder that is still in use', async () => {
    const { deps, logError } = harness()
    vi.mocked(deps.fs.rm).mockRejectedValueOnce(new Error('EBUSY'))

    await expect(removeAttachmentsRoot(deps)).resolves.toBeUndefined()
    expect(logError).toHaveBeenCalledTimes(1)
  })
})
