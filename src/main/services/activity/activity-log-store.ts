import { z } from 'zod'

import {
  ACTIVITY_APPS,
  ACTIVITY_KIND_APPS,
  MAX_ACTIVITY_ENTRIES,
  type ActivityApp,
  type ActivityEntry,
  type ActivityInput,
  type ActivityKind
} from '../../../shared/activity'
import { createAtomicTextFile, type AtomicTextFileDeps } from '../google/atomic-text-file'
import { DRIVE_FILE_ID_PATTERN } from '../google/config'

export const MAX_ACTIVITY_FILE_BYTES = 1024 * 1024
export const MAX_ACTIVITY_TITLE_LENGTH = 255
const MAX_ACTIVITY_ID_LENGTH = 64
const MAX_ACTIVITY_COUNT = 10_000
const FILE_VERSION = 1

export type SeedEntry = ActivityInput & { readonly at: string }

export type ActivityLogStoreDeps = Omit<AtomicTextFileDeps, 'maxBytes'> & {
  readonly now: () => Date
  readonly seed: () => Promise<ReadonlyArray<SeedEntry>>
}

export type ActivityQuery = {
  readonly app?: ActivityApp
  readonly limit?: number
}

export interface ActivityLogStore {
  list(query: ActivityQuery): Promise<ReadonlyArray<ActivityEntry>>
  record(input: ActivityInput): Promise<void>
  clear(): Promise<void>
}

const driveId = z.string().regex(DRIVE_FILE_ID_PATTERN)
const targetSchema = z
  .object({
    fileId: driveId.optional(),
    folderId: driveId.optional(),
    templateId: z.uuid().optional()
  })
  .refine((target) => Object.values(target).some((value) => value !== undefined))
const kinds = Object.keys(ACTIVITY_KIND_APPS) as [ActivityKind, ...ActivityKind[]]
const entrySchema = z
  .object({
    id: z.string().min(1).max(MAX_ACTIVITY_ID_LENGTH),
    app: z.enum(ACTIVITY_APPS),
    kind: z.enum(kinds),
    at: z.iso.datetime(),
    title: z.string().max(MAX_ACTIVITY_TITLE_LENGTH),
    target: targetSchema.optional(),
    place: z.string().max(MAX_ACTIVITY_TITLE_LENGTH).optional(),
    count: z.int().min(0).max(MAX_ACTIVITY_COUNT).optional()
  })
  .refine((entry) => ACTIVITY_KIND_APPS[entry.kind] === entry.app)
const fileSchema = z.object({ entries: z.array(z.unknown()) })

function newestFirst(entries: ReadonlyArray<ActivityEntry>): ActivityEntry[] {
  return [...entries].sort((left, right) => right.at.localeCompare(left.at))
}

function validEntries(entries: ReadonlyArray<unknown>): ActivityEntry[] {
  return entries.flatMap((entry) => {
    const parsed = entrySchema.safeParse(entry)
    return parsed.success ? [parsed.data] : []
  })
}

function parseLog(raw: string | null): ActivityEntry[] {
  if (raw === null) {
    return []
  }
  try {
    const parsed = fileSchema.safeParse(JSON.parse(raw))
    return parsed.success
      ? newestFirst(validEntries(parsed.data.entries)).slice(0, MAX_ACTIVITY_ENTRIES)
      : []
  } catch {
    return []
  }
}

function serialize(entries: ReadonlyArray<ActivityEntry>): string {
  const kept = newestFirst(entries).slice(0, MAX_ACTIVITY_ENTRIES)
  const text = JSON.stringify({ version: FILE_VERSION, entries: kept })
  if (Buffer.byteLength(text) <= MAX_ACTIVITY_FILE_BYTES) {
    return text
  }
  const overhead = Buffer.byteLength(JSON.stringify({ version: FILE_VERSION, entries: [] }))
  const sizes = kept.map((entry) => Buffer.byteLength(JSON.stringify(entry)) + 1)
  const fitting = sizes.reduce(
    (state, size) =>
      state.full || state.bytes + size > MAX_ACTIVITY_FILE_BYTES
        ? { ...state, full: true }
        : { bytes: state.bytes + size, count: state.count + 1, full: false },
    { bytes: overhead, count: 0, full: false }
  )
  return JSON.stringify({ version: FILE_VERSION, entries: kept.slice(0, fitting.count) })
}

function shortened(text: string): string {
  return text.slice(0, MAX_ACTIVITY_TITLE_LENGTH)
}

function entryOf(input: SeedEntry, id: string): ActivityEntry | null {
  const parsed = entrySchema.safeParse({
    ...input,
    id,
    app: ACTIVITY_KIND_APPS[input.kind],
    title: shortened(input.title),
    ...(input.place === undefined ? {} : { place: shortened(input.place) })
  })
  return parsed.success ? parsed.data : null
}

export function createActivityLogStore(deps: ActivityLogStoreDeps): ActivityLogStore {
  const file = createAtomicTextFile({ ...deps, maxBytes: MAX_ACTIVITY_FILE_BYTES })
  const migration: { done: Promise<void> | null } = { done: null }

  function entriesOf(inputs: ReadonlyArray<SeedEntry>): ActivityEntry[] {
    return inputs.flatMap((input) => {
      const entry = entryOf(input, deps.newId())
      return entry ? [entry] : []
    })
  }

  async function loadSeed(): Promise<ReadonlyArray<SeedEntry>> {
    try {
      return await deps.seed()
    } catch (error) {
      deps.logError(error)
      return []
    }
  }

  async function migrate(): Promise<void> {
    if ((await file.read()) !== null) {
      return
    }
    const seeded = entriesOf(await loadSeed())
    await file.update((current) => current ?? serialize(seeded))
  }

  function migrated(): Promise<void> {
    migration.done ??= migrate()
    return migration.done
  }

  return {
    async list({ app, limit }) {
      await migrated()
      const entries = parseLog(await file.read())
      const shown = app === undefined ? entries : entries.filter((entry) => entry.app === app)
      return shown.slice(0, limit ?? MAX_ACTIVITY_ENTRIES)
    },
    async record(input) {
      await migrated()
      const [entry] = entriesOf([{ ...input, at: deps.now().toISOString() }])
      if (!entry) {
        return
      }
      await file.update((current) => serialize([entry, ...parseLog(current)]))
    },
    async clear() {
      await migrated()
      await file.update(() => serialize([]))
    }
  }
}
