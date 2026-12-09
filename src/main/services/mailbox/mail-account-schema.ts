import { z } from 'zod'

import {
  MAX_MAIL_ADDRESS_LENGTH,
  MAX_MAIL_FOLDER_PATH_LENGTH,
  MAX_MAIL_HOST_LENGTH,
  MAX_MAIL_PASSWORD_LENGTH
} from '../../../shared/limits'
import {
  MAIL_SECURITY_MODES,
  type MailAccountInput,
  type MailServerSettings
} from '../../../shared/mailbox'

export const MIN_PORT = 1
export const MAX_PORT = 65_535
export const DEFAULT_FOLDER_PATH = 'INBOX'

const CONTROL_CHARACTERS = /\p{Cc}/u

export const mailAddressSchema = z.string().trim().max(MAX_MAIL_ADDRESS_LENGTH).pipe(z.email())

export const mailPasswordSchema = z
  .string()
  .min(1)
  .max(MAX_MAIL_PASSWORD_LENGTH)
  .refine((password) => !/[\r\n\0]/.test(password))

export const mailHostSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(MAX_MAIL_HOST_LENGTH)
  .pipe(z.hostname())

export const mailServerSchema: z.ZodType<MailServerSettings> = z.object({
  host: mailHostSchema,
  port: z.number().int().min(MIN_PORT).max(MAX_PORT),
  security: z.enum(MAIL_SECURITY_MODES)
})

export const mailFolderPathSchema = z
  .string()
  .min(1)
  .max(MAX_MAIL_FOLDER_PATH_LENGTH)
  .refine((path) => !CONTROL_CHARACTERS.test(path))

export const mailAccountInputSchema: z.ZodType<MailAccountInput> = z.object({
  address: mailAddressSchema,
  password: mailPasswordSchema,
  server: mailServerSchema
})

export const storedMailAccountSchema = z.object({
  address: mailAddressSchema,
  server: mailServerSchema,
  folderPath: mailFolderPathSchema
})

export type StoredMailAccount = z.infer<typeof storedMailAccountSchema>
