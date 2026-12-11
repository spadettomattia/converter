import { randomUUID } from 'node:crypto'
import { join, sep } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import type { TemplateDefinition, TemplatePage } from '../../../shared/template'
import { createTemplateStore, type TemplateStoreDeps } from './template-store'

const ROOT = join('C:', 'userData', 'templates')
const FIRST_ID = '11111111-1111-4111-8111-111111111111'
const SECOND_ID = '22222222-2222-4222-8222-222222222222'
const CREATED = new Date('2026-12-10T10:00:00.000Z')
const EDITED = new Date('2026-12-11T09:30:00.000Z')
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])
const A4: TemplatePage = { width: 595, height: 842, originX: 0, originY: 0, rotation: 0 }

function missing(): Error {
  return Object.assign(new Error('missing'), { code: 'ENOENT' })
}

type Harness = {
  readonly deps: TemplateStoreDeps
  readonly files: Map<string, Uint8Array>
  readonly logError: ReturnType<typeof vi.fn>
  readonly setNow: (date: Date) => void
}

function harness(ids: ReadonlyArray<string> = [FIRST_ID]): Harness {
  const files = new Map<string, Uint8Array>()
  const queue = [...ids]
  const clock = { now: CREATED }
  const logError = vi.fn()
  const deps: TemplateStoreDeps = {
    root: ROOT,
    join,
    newId: () => queue.shift() ?? randomUUID(),
    now: () => clock.now,
    fs: {
      mkdir: vi.fn(async () => undefined),
      readdir: vi.fn(async (path: string) => {
        const prefix = `${path}${sep}`
        const names = [...files.keys()]
          .filter((key) => key.startsWith(prefix))
          .map((key) => key.slice(prefix.length).split(sep)[0])
        if (names.length === 0) {
          throw missing()
        }
        return [...new Set(names)]
      }),
      readFile: vi.fn(async (path: string, maxBytes: number) => {
        const data = files.get(path)
        if (!data) {
          throw missing()
        }
        return data.subarray(0, maxBytes)
      }),
      writeFile: vi.fn(async (path: string, data: Uint8Array | string) => {
        files.set(path, typeof data === 'string' ? new TextEncoder().encode(data) : data)
      }),
      rename: vi.fn(async (from: string, to: string) => {
        const data = files.get(from)
        if (!data) {
          throw missing()
        }
        files.delete(from)
        files.set(to, data)
      }),
      rm: vi.fn(async (path: string) => {
        for (const key of [...files.keys()]) {
          if (key === path || key.startsWith(`${path}${sep}`)) {
            files.delete(key)
          }
        }
      })
    },
    logError
  }
  return { deps, files, logError, setNow: (date) => (clock.now = date) }
}

function jsonAt(files: Map<string, Uint8Array>, id: string): TemplateDefinition {
  return JSON.parse(new TextDecoder().decode(files.get(join(ROOT, id, 'template.json'))))
}

describe('createTemplateStore', () => {
  it('creates a template with the fields proposed from the PDF form', async () => {
    const { deps } = harness()
    const field = {
      id: 'capo',
      label: 'Capo servizio',
      type: 'text' as const,
      page: 0,
      rect: { x: 100, y: 122, width: 200, height: 20 },
      fontSize: 11,
      minFontSize: 7,
      align: 'left' as const,
      required: false
    }

    const created = await createTemplateStore(deps).create({
      name: 'Ordine di Servizio',
      pages: [A4],
      fields: [field],
      pdf: PDF
    })

    expect(created?.fields).toEqual([field])
  })

  it('creates a template folder with the PDF and a definition without fields', async () => {
    const { deps, files } = harness()
    const store = createTemplateStore(deps)

    const created = await store.create({ name: 'Ordine di Servizio', pages: [A4], pdf: PDF })

    expect(created).toEqual({
      schemaVersion: 1,
      id: FIRST_ID,
      name: 'Ordine di Servizio',
      pages: [A4],
      fields: [],
      fileNamePattern: 'Ordine di Servizio',
      createdAt: CREATED.toISOString(),
      updatedAt: CREATED.toISOString()
    })
    expect(files.get(join(ROOT, FIRST_ID, 'template.pdf'))).toEqual(PDF)
    expect(jsonAt(files, FIRST_ID)).toEqual(created)
    expect([...files.keys()].some((key) => key.endsWith('.tmp'))).toBe(false)
  })

  it('lists the saved templates by name with their page and field counts', async () => {
    const { deps } = harness()
    const store = createTemplateStore(deps)
    const verbale = await store.create({ name: 'Verbale', pages: [A4, A4], pdf: PDF })
    const ods = await store.create({ name: 'Ordine di Servizio', pages: [A4], pdf: PDF })

    expect(await store.list()).toEqual([
      {
        id: ods?.id,
        name: 'Ordine di Servizio',
        pageCount: 1,
        fieldCount: 0,
        updatedAt: CREATED.toISOString()
      },
      {
        id: verbale?.id,
        name: 'Verbale',
        pageCount: 2,
        fieldCount: 0,
        updatedAt: CREATED.toISOString()
      }
    ])
  })

  it('lists nothing when the templates folder does not exist yet', async () => {
    const { deps, logError } = harness()

    expect(await createTemplateStore(deps).list()).toEqual([])
    expect(logError).not.toHaveBeenCalled()
  })

  it('skips folders whose definition is damaged or not named by a template id', async () => {
    const { deps, files, logError } = harness()
    const store = createTemplateStore(deps)
    await store.create({ name: 'Ordine di Servizio', pages: [A4], pdf: PDF })
    files.set(join(ROOT, SECOND_ID, 'template.json'), new TextEncoder().encode('{"name":'))
    files.set(join(ROOT, 'notes', 'template.json'), jsonAtBytes(files, FIRST_ID))

    const listed = await store.list()

    expect(listed?.map((entry) => entry.id)).toEqual([FIRST_ID])
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('returns the definition and the PDF of a template', async () => {
    const { deps } = harness()
    const store = createTemplateStore(deps)
    const created = await store.create({ name: 'Ordine di Servizio', pages: [A4], pdf: PDF })

    expect(await store.get(FIRST_ID)).toEqual({ ok: true, template: created, pdf: PDF })
  })

  it('refuses ids that are not template ids before touching the disk', async () => {
    const { deps } = harness()
    const store = createTemplateStore(deps)

    expect(await store.get('..\\..\\Windows')).toEqual({ ok: false, reason: 'invalid' })
    expect(await store.remove('..')).toEqual({ ok: false, reason: 'invalid' })
    expect(deps.fs.readFile).not.toHaveBeenCalled()
    expect(deps.fs.rm).not.toHaveBeenCalled()
  })

  it('reports a template that is not there as missing', async () => {
    const { deps } = harness()

    expect(await createTemplateStore(deps).get(FIRST_ID)).toEqual({
      ok: false,
      reason: 'missing'
    })
  })

  it('saves edited fields, keeping the id, the pages and the creation date', async () => {
    const { deps, files, setNow } = harness()
    const store = createTemplateStore(deps)
    const created = await store.create({ name: 'Ordine di Servizio', pages: [A4], pdf: PDF })
    setNow(EDITED)
    const field = {
      id: 'zona',
      label: 'Zona controllo',
      type: 'text' as const,
      page: 0,
      rect: { x: 40, y: 360, width: 510, height: 20 },
      fontSize: 11,
      minFontSize: 8,
      align: 'left' as const,
      required: true
    }

    const result = await store.save({
      ...created,
      name: 'ODS',
      fields: [field],
      createdAt: EDITED.toISOString()
    })

    const expected = {
      ...created,
      name: 'ODS',
      fields: [field],
      updatedAt: EDITED.toISOString()
    }
    expect(result).toEqual({ ok: true, template: expected })
    expect(jsonAt(files, FIRST_ID)).toEqual(expected)
  })

  it('refuses a save that changes the page sizes taken from the PDF', async () => {
    const { deps } = harness()
    const store = createTemplateStore(deps)
    const created = await store.create({ name: 'Ordine di Servizio', pages: [A4], pdf: PDF })

    expect(await store.save({ ...created, pages: [{ ...A4, width: 300, height: 300 }] })).toEqual({
      ok: false,
      reason: 'invalid'
    })
  })

  it('refuses an invalid definition and a template that does not exist', async () => {
    const { deps } = harness()
    const store = createTemplateStore(deps)
    const created = await store.create({ name: 'Ordine di Servizio', pages: [A4], pdf: PDF })

    expect(await store.save({ ...created, name: '' })).toEqual({ ok: false, reason: 'invalid' })
    expect(await store.save({ ...created, id: SECOND_ID })).toEqual({
      ok: false,
      reason: 'missing'
    })
  })

  it('reports a template that is not there as missing when removing it', async () => {
    const { deps } = harness()

    expect(await createTemplateStore(deps).remove(FIRST_ID)).toEqual({
      ok: false,
      reason: 'missing'
    })
    expect(deps.fs.rm).not.toHaveBeenCalled()
  })

  it('logs and refuses a new template whose pages do not pass validation', async () => {
    const { deps, files, logError } = harness()

    const created = await createTemplateStore(deps).create({
      name: 'Planimetria',
      pages: [{ ...A4, width: 20_000 }],
      pdf: PDF
    })

    expect(created).toBeNull()
    expect(files.size).toBe(0)
    expect(logError).toHaveBeenCalled()
  })

  it('duplicates a template with its PDF, fields, file name and numbering', async () => {
    const { deps, files } = harness([FIRST_ID, SECOND_ID])
    const store = createTemplateStore(deps)
    const original = await store.create({ name: 'Ordine di Servizio', pages: [A4], pdf: PDF })
    const field = {
      id: 'numero',
      label: 'N°',
      type: 'number' as const,
      page: 0,
      rect: { x: 300, y: 100, width: 80, height: 20 },
      fontSize: 11,
      minFontSize: 7,
      align: 'left' as const,
      required: true
    }
    await store.save({
      ...original,
      fields: [field],
      fileNamePattern: 'ODS {n}',
      numbering: { fieldId: 'numero', pattern: '{n}-{yyyy}', resetYearly: true }
    })

    const copy = await store.duplicate(FIRST_ID)

    expect(copy).toMatchObject({
      ok: true,
      template: {
        name: 'Copia di Ordine di Servizio',
        fields: [field],
        fileNamePattern: 'ODS {n}',
        numbering: { fieldId: 'numero', pattern: '{n}-{yyyy}', resetYearly: true }
      }
    })
    const copyId = copy.ok ? copy.template.id : ''
    expect(copyId).not.toBe(original?.id)
    expect(files.get(join(ROOT, copyId, 'template.pdf'))).toEqual(PDF)
    expect(jsonAt(files, FIRST_ID).name).toBe('Ordine di Servizio')
  })

  it('keeps the name of a copy within the limit', async () => {
    const { deps } = harness([FIRST_ID, SECOND_ID])
    const store = createTemplateStore(deps)
    await store.create({ name: 'x'.repeat(120), pages: [A4], pdf: PDF })

    const copy = await store.duplicate(FIRST_ID)

    expect(copy.ok && copy.template.name).toBe(`Copia di ${'x'.repeat(111)}`)
  })

  it('reports a missing template when duplicating', async () => {
    const { deps } = harness()

    expect(await createTemplateStore(deps).duplicate(FIRST_ID)).toEqual({
      ok: false,
      reason: 'missing'
    })
  })

  it('removes the whole template folder', async () => {
    const { deps, files } = harness()
    const store = createTemplateStore(deps)
    await store.create({ name: 'Ordine di Servizio', pages: [A4], pdf: PDF })

    expect(await store.remove(FIRST_ID)).toEqual({ ok: true })
    expect(files.size).toBe(0)
    expect(deps.fs.rm).toHaveBeenCalledWith(join(ROOT, FIRST_ID))
  })

  it('cleans up the folder and returns null when writing a new template fails', async () => {
    const { deps, files, logError } = harness()
    vi.mocked(deps.fs.rename).mockRejectedValueOnce(new Error('disk full'))

    const created = await createTemplateStore(deps).create({
      name: 'Ordine di Servizio',
      pages: [A4],
      pdf: PDF
    })

    expect(created).toBeNull()
    expect(files.size).toBe(0)
    expect(logError).toHaveBeenCalled()
  })
})

function jsonAtBytes(files: Map<string, Uint8Array>, id: string): Uint8Array {
  return files.get(join(ROOT, id, 'template.json')) ?? new Uint8Array()
}
