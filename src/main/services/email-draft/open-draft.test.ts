import { join } from 'node:path'
import PostalMime from 'postal-mime'
import { describe, expect, it, vi } from 'vitest'

import type { ParsedAttachment } from '../eml-parser'
import { cleanupOldDrafts, DRAFT_RETENTION_MS, openEmailDraft, type DraftDeps } from './open-draft'

const ROOT = join('C:', 'Temp', 'eml-converter-drafts')
const NOW = 1_800_000_000_000
const DOCUMENT = { fileName: 'Report Q3.pdf', mimeType: 'application/pdf' }
const BYTES = new Uint8Array([1, 2, 3, 250])

type Harness = {
  readonly deps: DraftDeps
  readonly files: Map<string, Uint8Array | string>
  readonly openPath: ReturnType<typeof vi.fn>
  readonly openExternal: ReturnType<typeof vi.fn>
  readonly showItemInFolder: ReturnType<typeof vi.fn>
}

function harness(openPathResult = ''): Harness {
  const files = new Map<string, Uint8Array | string>()
  const openPath = vi.fn(async () => openPathResult)
  const openExternal = vi.fn(async () => undefined)
  const showItemInFolder = vi.fn()
  const deps: DraftDeps = {
    draftsRoot: ROOT,
    newId: () => 'draft-1',
    now: () => NOW,
    fs: {
      mkdir: vi.fn(async () => undefined),
      writeFile: vi.fn(async (path: string, data: Uint8Array | string) => {
        files.set(path, data)
      }),
      readdir: vi.fn(async () => []),
      stat: vi.fn(async () => ({ mtimeMs: NOW })),
      rm: vi.fn(async () => undefined)
    },
    openPath,
    openExternal,
    showItemInFolder,
    logError: vi.fn()
  }
  return { deps, files, openPath, openExternal, showItemInFolder }
}

const EML_PATH = join(ROOT, 'draft-1', 'Report Q3.eml')
const DOCUMENT_PATH = join(ROOT, 'draft-1', 'Report Q3.pdf')

describe('openEmailDraft', () => {
  it('writes the draft under the drafts folder and opens it', async () => {
    const { deps, files, openPath } = harness()

    const mode = await openEmailDraft(
      { subject: 'Report Q3', document: DOCUMENT, bytes: BYTES, attachments: [] },
      deps
    )

    expect(mode).toBe('draft')
    expect(openPath).toHaveBeenCalledWith(EML_PATH)
    const parsed = await PostalMime.parse(Buffer.from(files.get(EML_PATH) as Uint8Array))
    expect(parsed.subject).toBe('Report Q3')
    expect(new Uint8Array(parsed.attachments[0].content as ArrayBuffer)).toEqual(BYTES)
  })

  it('uses the fallback subject when the email has none', async () => {
    const { deps, files } = harness()

    await openEmailDraft(
      { subject: '   ', document: DOCUMENT, bytes: BYTES, attachments: [] },
      deps
    )

    const parsed = await PostalMime.parse(Buffer.from(files.get(EML_PATH) as Uint8Array))
    expect(parsed.subject).toBe('Documento')
  })

  it('falls back to a mailto link and shows the document when the draft cannot be opened', async () => {
    const { deps, files, openExternal, showItemInFolder } = harness('No application is associated')

    const mode = await openEmailDraft(
      { subject: 'Costi & ricavi? #1 è ok', document: DOCUMENT, bytes: BYTES, attachments: [] },
      deps
    )

    expect(mode).toBe('mailto')
    expect(openExternal).toHaveBeenCalledWith(
      `mailto:?subject=${encodeURIComponent('Costi & ricavi? #1 è ok')}`
    )
    expect(files.get(DOCUMENT_PATH)).toEqual(BYTES)
    expect(showItemInFolder).toHaveBeenCalledWith(DOCUMENT_PATH)
  })

  it('does not write the document next to the draft when the draft opens', async () => {
    const { deps, files } = harness()

    await openEmailDraft(
      { subject: 'Report Q3', document: DOCUMENT, bytes: BYTES, attachments: [] },
      deps
    )

    expect(files.has(DOCUMENT_PATH)).toBe(false)
  })
})

function parsedAttachment(id: string, filename: string, byte: number): ParsedAttachment {
  return {
    meta: {
      id,
      filename,
      mimeType: 'application/pdf',
      size: 1,
      inline: false,
      embedded: false
    },
    content: new Uint8Array([byte])
  }
}

describe('openEmailDraft with attachments', () => {
  const ATTACHMENTS = [parsedAttachment('a', 'fattura.pdf', 11), parsedAttachment('b', 'x.pdf', 22)]

  it('attaches the original files to the draft', async () => {
    const { deps, files } = harness()

    await openEmailDraft(
      { subject: 'Report Q3', document: DOCUMENT, bytes: BYTES, attachments: ATTACHMENTS },
      deps
    )

    const parsed = await PostalMime.parse(Buffer.from(files.get(EML_PATH) as Uint8Array))
    expect(parsed.attachments.map((item) => item.filename)).toEqual([
      'Report Q3.pdf',
      'fattura.pdf',
      'x.pdf'
    ])
    expect(new Uint8Array(parsed.attachments[1].content as ArrayBuffer)).toEqual(
      new Uint8Array([11])
    )
  })

  it('does not write the attachments next to the draft when it opens', async () => {
    const { deps, files } = harness()

    await openEmailDraft(
      { subject: 'Report Q3', document: DOCUMENT, bytes: BYTES, attachments: ATTACHMENTS },
      deps
    )

    expect(files.has(join(ROOT, 'draft-1', 'fattura.pdf'))).toBe(false)
  })

  it('writes the document and the attachments in the shown folder for the mailto fallback', async () => {
    const { deps, files, showItemInFolder } = harness('No application is associated')

    const mode = await openEmailDraft(
      { subject: 'Report Q3', document: DOCUMENT, bytes: BYTES, attachments: ATTACHMENTS },
      deps
    )

    expect(mode).toBe('mailto')
    expect(files.get(DOCUMENT_PATH)).toEqual(BYTES)
    expect(files.get(join(ROOT, 'draft-1', 'fattura.pdf'))).toEqual(new Uint8Array([11]))
    expect(files.get(join(ROOT, 'draft-1', 'x.pdf'))).toEqual(new Uint8Array([22]))
    expect(showItemInFolder).toHaveBeenCalledWith(DOCUMENT_PATH)
  })

  it('never lets an attachment replace the document or the draft file', async () => {
    const { deps, files } = harness('No application is associated')
    const clashing = [
      parsedAttachment('a', 'Report Q3.pdf', 11),
      parsedAttachment('b', 'Report Q3.eml', 22)
    ]

    await openEmailDraft(
      { subject: 'Report Q3', document: DOCUMENT, bytes: BYTES, attachments: clashing },
      deps
    )

    expect(files.get(DOCUMENT_PATH)).toEqual(BYTES)
    expect(files.get(join(ROOT, 'draft-1', 'Report Q3 (1).pdf'))).toEqual(new Uint8Array([11]))
    expect(files.get(join(ROOT, 'draft-1', 'Report Q3 (1).eml'))).toEqual(new Uint8Array([22]))
  })
})

describe('cleanupOldDrafts', () => {
  it('keeps drafts for one hour', () => {
    expect(DRAFT_RETENTION_MS).toBe(60 * 60 * 1000)
  })

  const OLD = NOW - DRAFT_RETENTION_MS - 1
  const FRESH = NOW - DRAFT_RETENTION_MS + 60_000

  function withEntries(entries: Readonly<Record<string, number>>): Harness {
    const base = harness()
    const deps: DraftDeps = {
      ...base.deps,
      fs: {
        ...base.deps.fs,
        readdir: vi.fn(async () => Object.keys(entries)),
        stat: vi.fn(async (path: string) => {
          const name = path.slice(ROOT.length + 1)
          return { mtimeMs: entries[name] }
        })
      }
    }
    return { ...base, deps }
  }

  it('removes only the folders older than one hour', async () => {
    const { deps } = withEntries({ stale: OLD, recent: FRESH })

    await cleanupOldDrafts(deps)

    expect(deps.fs.rm).toHaveBeenCalledTimes(1)
    expect(deps.fs.rm).toHaveBeenCalledWith(join(ROOT, 'stale'), { recursive: true, force: true })
  })

  it('keeps going and logs when one folder cannot be removed', async () => {
    const { deps } = withEntries({ first: OLD, second: OLD })
    vi.mocked(deps.fs.rm).mockRejectedValueOnce(new Error('EBUSY'))

    await cleanupOldDrafts(deps)

    expect(deps.fs.rm).toHaveBeenCalledTimes(2)
    expect(deps.logError).toHaveBeenCalledTimes(1)
  })

  it('stays silent when the drafts folder does not exist yet', async () => {
    const { deps } = harness()
    vi.mocked(deps.fs.readdir).mockRejectedValueOnce(
      Object.assign(new Error('missing'), { code: 'ENOENT' })
    )

    await expect(cleanupOldDrafts(deps)).resolves.toBeUndefined()
    expect(deps.logError).not.toHaveBeenCalled()
  })

  it('logs and survives an unreadable drafts folder', async () => {
    const { deps } = harness()
    vi.mocked(deps.fs.readdir).mockRejectedValueOnce(
      Object.assign(new Error('denied'), { code: 'EACCES' })
    )

    await expect(cleanupOldDrafts(deps)).resolves.toBeUndefined()
    expect(deps.logError).toHaveBeenCalledTimes(1)
  })
})
