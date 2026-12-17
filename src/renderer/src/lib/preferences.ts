import { z } from 'zod'

import { OUTPUT_FORMATS, type OutputFormat } from '@shared/output-format'
import { THEME_MODES, type ThemeMode } from '@shared/theme'

export type Preferences = {
  readonly format: OutputFormat
  readonly includeAttachments: boolean
  readonly defaultTemplateId: string | null
  readonly fillEmailWidth: number | null
  readonly theme: ThemeMode
}

export const DEFAULT_PREFERENCES: Preferences = {
  format: 'pdf',
  includeAttachments: true,
  defaultTemplateId: null,
  fillEmailWidth: null,
  theme: 'system'
}

const STORAGE_KEY = 'converti.preferences'
const MIN_STORED_WIDTH = 200
const MAX_STORED_WIDTH = 4000

const storedSchema = z.object({
  format: z.enum(OUTPUT_FORMATS).catch(DEFAULT_PREFERENCES.format),
  includeAttachments: z.boolean().catch(DEFAULT_PREFERENCES.includeAttachments),
  defaultTemplateId: z.uuid().nullable().catch(DEFAULT_PREFERENCES.defaultTemplateId),
  fillEmailWidth: z
    .number()
    .int()
    .min(MIN_STORED_WIDTH)
    .max(MAX_STORED_WIDTH)
    .nullable()
    .catch(DEFAULT_PREFERENCES.fillEmailWidth),
  theme: z.enum(THEME_MODES).catch(DEFAULT_PREFERENCES.theme)
})

function defaultStorage(): Storage | undefined {
  return typeof localStorage === 'undefined' ? undefined : localStorage
}

function readStored(storage: Storage): unknown {
  try {
    return JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null')
  } catch {
    return null
  }
}

export function loadPreferences(storage: Storage | undefined = defaultStorage()): Preferences {
  if (!storage) {
    return DEFAULT_PREFERENCES
  }
  const parsed = storedSchema.safeParse(readStored(storage))
  return parsed.success ? parsed.data : DEFAULT_PREFERENCES
}

export function savePreferences(
  preferences: Preferences,
  storage: Storage | undefined = defaultStorage()
): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(preferences))
  } catch {
    return
  }
}
