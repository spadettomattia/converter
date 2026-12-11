import { z } from 'zod'

import {
  MAX_TEMPLATE_FILE_BYTES,
  MAX_TEMPLATE_NAME_LENGTH,
  MAX_TEMPLATE_PDF_BYTES
} from '../../../shared/limits'
import {
  TEMPLATE_SCHEMA_VERSION,
  type TemplateDefinition,
  type TemplateField,
  type TemplateGetResult,
  type TemplateNumbering,
  type TemplatePage,
  type TemplateRemoveResult,
  type TemplateSaveResult,
  type TemplateSummary
} from '../../../shared/template'
import { parseTemplateDefinition } from './template-schema'

export const TEMPLATE_PDF_FILE_NAME = 'template.pdf'
export const TEMPLATE_JSON_FILE_NAME = 'template.json'
const COPY_PREFIX = 'Copia di '

const MISSING_ENTRY_CODE = 'ENOENT'
const TEMP_SUFFIX = '.tmp'
const TEMPLATE_ID_SCHEMA = z.uuid()

export type TemplateStoreDeps = {
  readonly root: string
  readonly join: (...parts: string[]) => string
  readonly newId: () => string
  readonly now: () => Date
  readonly fs: {
    readonly mkdir: (path: string, options: { recursive: true }) => Promise<unknown>
    readonly readdir: (path: string) => Promise<ReadonlyArray<string>>
    readonly readFile: (path: string, maxBytes: number) => Promise<Uint8Array>
    readonly writeFile: (path: string, data: Uint8Array | string) => Promise<void>
    readonly rename: (from: string, to: string) => Promise<void>
    readonly rm: (path: string) => Promise<void>
  }
  readonly logError: (error: unknown) => void
}

export type NewTemplate = {
  readonly name: string
  readonly pages: ReadonlyArray<TemplatePage>
  readonly fields?: ReadonlyArray<TemplateField>
  readonly fileNamePattern?: string
  readonly numbering?: TemplateNumbering
  readonly pdf: Uint8Array
}

export interface TemplateStore {
  list(): Promise<ReadonlyArray<TemplateSummary> | null>
  get(id: string): Promise<TemplateGetResult>
  create(input: NewTemplate): Promise<TemplateDefinition | null>
  save(input: unknown): Promise<TemplateSaveResult>
  remove(id: string): Promise<TemplateRemoveResult>
  duplicate(id: string): Promise<TemplateSaveResult>
}

type Loaded =
  | { readonly status: 'ok'; readonly template: TemplateDefinition }
  | { readonly status: 'missing' | 'invalid' | 'failed' }

function isMissingEntry(error: unknown): boolean {
  return (error as { readonly code?: unknown } | null)?.code === MISSING_ENTRY_CODE
}

function isTemplateId(id: unknown): id is string {
  return TEMPLATE_ID_SCHEMA.safeParse(id).success
}

function summaryOf(template: TemplateDefinition): TemplateSummary {
  return {
    id: template.id,
    name: template.name,
    pageCount: template.pages.length,
    fieldCount: template.fields.length,
    updatedAt: template.updatedAt
  }
}

function samePage(left: TemplatePage, right: TemplatePage): boolean {
  return (
    left.width === right.width &&
    left.height === right.height &&
    left.originX === right.originX &&
    left.originY === right.originY &&
    left.rotation === right.rotation
  )
}

export function samePages(
  left: ReadonlyArray<TemplatePage>,
  right: ReadonlyArray<TemplatePage>
): boolean {
  return left.length === right.length && left.every((page, index) => samePage(page, right[index]))
}

export function createTemplateStore(deps: TemplateStoreDeps): TemplateStore {
  const queue: { tail: Promise<unknown> } = { tail: Promise.resolve() }

  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.tail.then(task)
    queue.tail = run.catch(() => undefined)
    return run
  }

  const folderOf = (id: string): string => deps.join(deps.root, id)
  const fileOf = (id: string, name: string): string => deps.join(folderOf(id), name)

  async function readLimited(path: string, maxBytes: number): Promise<Uint8Array | null> {
    const data = await deps.fs.readFile(path, maxBytes + 1)
    return data.byteLength > maxBytes ? null : data
  }

  async function load(id: string): Promise<Loaded> {
    try {
      const raw = await readLimited(fileOf(id, TEMPLATE_JSON_FILE_NAME), MAX_TEMPLATE_FILE_BYTES)
      const template = raw && parseTemplateDefinition(JSON.parse(new TextDecoder().decode(raw)))
      if (!template || template.id !== id) {
        deps.logError(new Error(`Template ${id} has an invalid definition`))
        return { status: 'invalid' }
      }
      return { status: 'ok', template }
    } catch (error) {
      if (isMissingEntry(error)) {
        return { status: 'missing' }
      }
      deps.logError(error)
      return { status: error instanceof SyntaxError ? 'invalid' : 'failed' }
    }
  }

  async function writeAtomically(path: string, data: Uint8Array | string): Promise<void> {
    const temporaryPath = `${path}.${deps.newId()}${TEMP_SUFFIX}`
    try {
      await deps.fs.writeFile(temporaryPath, data)
      await deps.fs.rename(temporaryPath, path)
    } catch (error) {
      await deps.fs.rm(temporaryPath).catch(() => undefined)
      throw error
    }
  }

  const writeDefinition = (template: TemplateDefinition): Promise<void> =>
    writeAtomically(fileOf(template.id, TEMPLATE_JSON_FILE_NAME), JSON.stringify(template))

  async function list(): Promise<ReadonlyArray<TemplateSummary> | null> {
    let names: ReadonlyArray<string>
    try {
      names = await deps.fs.readdir(deps.root)
    } catch (error) {
      if (isMissingEntry(error)) {
        return []
      }
      deps.logError(error)
      return null
    }
    const loaded = await Promise.all(names.filter(isTemplateId).map(load))
    return loaded
      .flatMap((entry) => (entry.status === 'ok' ? [summaryOf(entry.template)] : []))
      .sort((left, right) => left.name.localeCompare(right.name, 'it'))
  }

  async function get(id: string): Promise<TemplateGetResult> {
    if (!isTemplateId(id)) {
      return { ok: false, reason: 'invalid' }
    }
    const loaded = await load(id)
    if (loaded.status !== 'ok') {
      return { ok: false, reason: loaded.status }
    }
    try {
      const pdf = await readLimited(fileOf(id, TEMPLATE_PDF_FILE_NAME), MAX_TEMPLATE_PDF_BYTES)
      return pdf ? { ok: true, template: loaded.template, pdf } : { ok: false, reason: 'invalid' }
    } catch (error) {
      if (isMissingEntry(error)) {
        return { ok: false, reason: 'missing' }
      }
      deps.logError(error)
      return { ok: false, reason: 'failed' }
    }
  }

  async function create(input: NewTemplate): Promise<TemplateDefinition | null> {
    const timestamp = deps.now().toISOString()
    const template = parseTemplateDefinition({
      schemaVersion: TEMPLATE_SCHEMA_VERSION,
      id: deps.newId(),
      name: input.name,
      pages: input.pages,
      fields: input.fields ?? [],
      fileNamePattern: input.fileNamePattern ?? input.name,
      ...(input.numbering ? { numbering: input.numbering } : {}),
      createdAt: timestamp,
      updatedAt: timestamp
    })
    if (!template) {
      deps.logError(new Error('A new template did not pass validation'))
      return null
    }
    try {
      await deps.fs.mkdir(folderOf(template.id), { recursive: true })
      await writeAtomically(fileOf(template.id, TEMPLATE_PDF_FILE_NAME), input.pdf)
      await writeDefinition(template)
      return template
    } catch (error) {
      deps.logError(error)
      await deps.fs.rm(folderOf(template.id)).catch(() => undefined)
      return null
    }
  }

  async function save(input: unknown): Promise<TemplateSaveResult> {
    const edited = parseTemplateDefinition(input)
    if (!edited) {
      return { ok: false, reason: 'invalid' }
    }
    const loaded = await load(edited.id)
    if (loaded.status !== 'ok') {
      return { ok: false, reason: loaded.status }
    }
    if (!samePages(loaded.template.pages, edited.pages)) {
      return { ok: false, reason: 'invalid' }
    }
    const template: TemplateDefinition = {
      ...edited,
      createdAt: loaded.template.createdAt,
      updatedAt: deps.now().toISOString()
    }
    try {
      await writeDefinition(template)
      return { ok: true, template }
    } catch (error) {
      deps.logError(error)
      return { ok: false, reason: 'failed' }
    }
  }

  async function remove(id: string): Promise<TemplateRemoveResult> {
    if (!isTemplateId(id)) {
      return { ok: false, reason: 'invalid' }
    }
    const loaded = await load(id)
    if (loaded.status === 'missing' || loaded.status === 'failed') {
      return { ok: false, reason: loaded.status }
    }
    try {
      await deps.fs.rm(folderOf(id))
      return { ok: true }
    } catch (error) {
      deps.logError(error)
      return { ok: false, reason: 'failed' }
    }
  }

  async function duplicate(id: string): Promise<TemplateSaveResult> {
    const source = await get(id)
    if (!source.ok) {
      return source
    }
    const { template, pdf } = source
    const copy = await create({
      name: `${COPY_PREFIX}${template.name}`.slice(0, MAX_TEMPLATE_NAME_LENGTH).trim(),
      pages: template.pages,
      fields: template.fields,
      fileNamePattern: template.fileNamePattern,
      numbering: template.numbering,
      pdf
    })
    return copy ? { ok: true, template: copy } : { ok: false, reason: 'failed' }
  }

  return {
    list: () => enqueue(list),
    get: (id) => enqueue(() => get(id)),
    create: (input) => enqueue(() => create(input)),
    save: (input) => enqueue(() => save(input)),
    remove: (id) => enqueue(() => remove(id)),
    duplicate: (id) => enqueue(() => duplicate(id))
  }
}
