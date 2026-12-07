import { z } from 'zod'

import { OUTPUT_FORMATS, type OutputFormat } from '@shared/output-format'

export type Preferences = {
  readonly format: OutputFormat
  readonly includeAttachments: boolean
  readonly askBeforeUpload: boolean
}

export const DEFAULT_PREFERENCES: Preferences = {
  format: 'pdf',
  includeAttachments: true,
  askBeforeUpload: true
}

const STORAGE_KEY = 'converti.preferences'

const storedSchema = z.object({
  format: z.enum(OUTPUT_FORMATS).catch(DEFAULT_PREFERENCES.format),
  includeAttachments: z.boolean().catch(DEFAULT_PREFERENCES.includeAttachments),
  askBeforeUpload: z.boolean().catch(DEFAULT_PREFERENCES.askBeforeUpload)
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
