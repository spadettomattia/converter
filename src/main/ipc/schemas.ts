import { z } from 'zod'

import type { EmlFileEntry } from '../../shared/ipc'
import {
  MAX_EML_SIZE_BYTES,
  MAX_FILE_NAME_LENGTH,
  MAX_FILES_PER_REQUEST
} from '../../shared/limits'

export const parseRequestSchema = z.array(z.unknown()).max(MAX_FILES_PER_REQUEST)

export const emlFileEntrySchema: z.ZodType<EmlFileEntry> = z.object({
  name: z.string().min(1).max(MAX_FILE_NAME_LENGTH),
  data: z.custom<Uint8Array>(
    (value) => value instanceof Uint8Array && value.length <= MAX_EML_SIZE_BYTES
  )
})

export const removeRequestSchema = z.object({ emailId: z.uuid() })
