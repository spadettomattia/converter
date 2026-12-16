import { z } from 'zod'

import {
  ACTIVITY_APPS,
  MAX_ACTIVITY_ENTRIES,
  type ActivityListRequest
} from '../../shared/activity'
import type { DocAttrs, DocMark, DocNode } from '../../shared/document'
import { DRIVE_SHARE_ROLES } from '../../shared/ipc'
import type {
  DriveAttachmentsRequest,
  DriveCreateFolderRequest,
  DriveFolderListRequest,
  DriveCloudStatusRequest,
  DriveSharingChange,
  DriveSharingRequest,
  DriveRenameRequest,
  DriveTrashRequest,
  EmlFileEntry,
  ExportRequest,
  OpenAttachmentRequest
} from '../../shared/ipc'
import {
  MAX_ATTACHMENT_ID_LENGTH,
  MAX_ATTACHMENT_IDS_PER_REQUEST,
  MAX_DOC_ATTR_LENGTH,
  MAX_DOC_MARKS_PER_NODE,
  MAX_DOC_TEXT_LENGTH,
  MAX_EML_SIZE_BYTES,
  MAX_FILE_NAME_LENGTH,
  MAX_FILES_PER_REQUEST,
  MAX_HREF_LENGTH,
  MAX_TABLE_SPAN,
  MAX_TEMPLATE_FIELDS,
  MAX_TEMPLATE_PDF_BYTES,
  MAX_TEMPLATE_VALUE_LENGTH
} from '../../shared/limits'
import type { MailboxListRequest, MailboxSelectFolderRequest } from '../../shared/mailbox'
import { OUTPUT_FORMATS } from '../../shared/output-format'
import { DRIVE_FILE_ID_PATTERN } from '../services/google/config'
import {
  mailAccountInputSchema,
  mailFolderPathSchema
} from '../services/mailbox/mail-account-schema'
import { isWithinDocLimits } from './doc-tree-limits'

export const parseRequestSchema = z.array(z.unknown()).max(MAX_FILES_PER_REQUEST)

export const emlFileEntrySchema: z.ZodType<EmlFileEntry> = z.object({
  name: z.string().min(1).max(MAX_FILE_NAME_LENGTH),
  data: z.custom<Uint8Array>(
    (value) => value instanceof Uint8Array && value.length <= MAX_EML_SIZE_BYTES
  )
})

export const removeRequestSchema = z.object({ emailId: z.uuid() })

export const templateIdRequestSchema = z.object({ id: z.uuid() })

export const templateFileRequestSchema = z.object({
  name: z.string().min(1).max(MAX_FILE_NAME_LENGTH),
  data: z.custom<Uint8Array>(
    (value) => value instanceof Uint8Array && value.length <= MAX_TEMPLATE_PDF_BYTES
  )
})

export const templateSaveRequestSchema = z.object({ template: z.unknown() })

const MAX_TEMPLATE_FIELD_ID_LENGTH = 40

export const templateFillRequestSchema = z.object({
  id: z.uuid(),
  values: z
    .record(
      z.string().min(1).max(MAX_TEMPLATE_FIELD_ID_LENGTH),
      z.union([z.string().max(MAX_TEMPLATE_VALUE_LENGTH), z.boolean()])
    )
    .refine((values) => Object.keys(values).length <= MAX_TEMPLATE_FIELDS)
})

export const openListedRequestSchema = z.object({ entryId: z.uuid() })

export const mailboxConnectRequestSchema = mailAccountInputSchema

export const mailboxSelectFolderRequestSchema: z.ZodType<MailboxSelectFolderRequest> = z.object({
  folderPath: mailFolderPathSchema
})

export const mailboxListRequestSchema: z.ZodType<MailboxListRequest> = z.object({
  count: z.number().int()
})

export const mailboxOpenRequestSchema = openListedRequestSchema

const NODE_TYPES = [
  'doc',
  'paragraph',
  'heading',
  'text',
  'bulletList',
  'orderedList',
  'listItem',
  'table',
  'tableRow',
  'tableHeader',
  'tableCell',
  'image',
  'hardBreak',
  'blockquote',
  'codeBlock',
  'horizontalRule'
] as const

const MARK_TYPES = ['bold', 'italic', 'underline', 'strike', 'code', 'link'] as const

const ATTRS_BY_TYPE: Readonly<Record<string, ReadonlyArray<string>>> = {
  heading: ['level'],
  orderedList: ['start'],
  tableHeader: ['colspan', 'rowspan'],
  tableCell: ['colspan', 'rowspan'],
  image: ['src', 'alt'],
  link: ['href']
}

const MAX_ALT_LENGTH = 2_000
const MAX_LIST_START = 1_000_000

const spanSchema = z.number().int().min(1).max(MAX_TABLE_SPAN)

const attrsSchema = z.object({
  level: z.number().int().min(1).max(6).nullish(),
  start: z.number().int().min(0).max(MAX_LIST_START).nullish(),
  colspan: spanSchema.nullish(),
  rowspan: spanSchema.nullish(),
  src: z.string().max(MAX_DOC_ATTR_LENGTH).nullish(),
  alt: z.string().max(MAX_ALT_LENGTH).nullish(),
  href: z.string().max(MAX_HREF_LENGTH).nullish()
})

function pickAttrs(
  type: string,
  attrs: z.output<typeof attrsSchema> | undefined
): DocAttrs | undefined {
  const entries = (ATTRS_BY_TYPE[type] ?? [])
    .map((key) => [key, attrs?.[key as keyof typeof attrs]] as const)
    .filter(([, value]) => value !== null && value !== undefined)
  return entries.length > 0 ? Object.fromEntries(entries) : undefined
}

const markSchema: z.ZodType<DocMark> = z
  .object({ type: z.enum(MARK_TYPES), attrs: attrsSchema.optional() })
  .transform(({ type, attrs }) => ({ type, attrs: pickAttrs(type, attrs) }))

const docNodeSchema: z.ZodType<DocNode> = z.lazy(() =>
  z
    .object({
      type: z.enum(NODE_TYPES),
      attrs: attrsSchema.optional(),
      content: z.array(docNodeSchema).optional(),
      marks: z.array(markSchema).max(MAX_DOC_MARKS_PER_NODE).optional(),
      text: z.string().max(MAX_DOC_TEXT_LENGTH).optional()
    })
    .transform(({ attrs, ...node }) => ({ ...node, attrs: pickAttrs(node.type, attrs) }))
)

export const exportRequestSchema: z.ZodType<ExportRequest> = z.object({
  emailId: z.uuid(),
  format: z.enum(OUTPUT_FORMATS),
  content: z
    .custom<unknown>(isWithinDocLimits)
    .pipe(docNodeSchema)
    .refine((node) => node.type === 'doc'),
  includeAttachments: z.boolean()
})

const MAX_DRIVE_FOLDER_NAME_LENGTH = 100
const FORBIDDEN_FOLDER_NAME_CHARS = /[\p{Cc}؜‎‏‪-‮⁦-⁩/\\]/u
export const DRIVE_ROOT_ID = 'root'

function driveNameSchema(maxLength: number): z.ZodString {
  return z
    .string()
    .trim()
    .min(1)
    .max(maxLength)
    .refine((name) => !FORBIDDEN_FOLDER_NAME_CHARS.test(name))
}

export const driveFolderNameSchema = driveNameSchema(MAX_DRIVE_FOLDER_NAME_LENGTH)

export const driveFolderIdSchema = z.string().regex(DRIVE_FILE_ID_PATTERN)

const driveParentIdSchema = z.union([z.literal(DRIVE_ROOT_ID), driveFolderIdSchema])

export const driveFolderListRequestSchema: z.ZodType<DriveFolderListRequest> = z.union([
  z.object({ section: z.enum(['shared', 'mine']) }),
  z.object({ parentId: driveParentIdSchema })
])

export const driveCreateFolderRequestSchema: z.ZodType<DriveCreateFolderRequest> = z.object({
  parentId: driveParentIdSchema,
  name: driveFolderNameSchema
})

const attachmentIdSchema = z.string().min(1).max(MAX_ATTACHMENT_ID_LENGTH)

export const driveAttachmentsRequestSchema: z.ZodType<DriveAttachmentsRequest> = z.object({
  emailId: z.uuid(),
  folderId: driveFolderIdSchema,
  attachmentIds: z.array(attachmentIdSchema).min(1).max(MAX_ATTACHMENT_IDS_PER_REQUEST)
})

const MAX_EMAIL_LENGTH = 254
const MAX_SHARE_MESSAGE_LENGTH = 2000
const DRIVE_PERMISSION_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/

const driveFileIdSchema = z.string().regex(DRIVE_FILE_ID_PATTERN)
const drivePermissionIdSchema = z.string().regex(DRIVE_PERMISSION_ID_PATTERN)
const driveShareRoleSchema = z.enum(DRIVE_SHARE_ROLES)
const shareEmailSchema = z.string().trim().toLowerCase().max(MAX_EMAIL_LENGTH).pipe(z.email())

export const MAX_CLOUD_STATUS_IDS = 50

export const driveCloudStatusRequestSchema: z.ZodType<DriveCloudStatusRequest> = z.object({
  fileIds: z.array(driveFileIdSchema).min(1).max(MAX_CLOUD_STATUS_IDS)
})

export const driveSharingRequestSchema: z.ZodType<DriveSharingRequest> = z.object({
  fileId: driveFileIdSchema
})

export const driveTrashRequestSchema: z.ZodType<DriveTrashRequest> = z.object({
  fileId: driveFileIdSchema
})

export const driveRenameRequestSchema: z.ZodType<DriveRenameRequest> = z.object({
  fileId: driveFileIdSchema,
  name: driveNameSchema(MAX_FILE_NAME_LENGTH)
})

export const driveSharingChangeSchema: z.ZodType<DriveSharingChange> = z.discriminatedUnion(
  'action',
  [
    z.object({
      action: z.literal('add'),
      fileId: driveFileIdSchema,
      email: shareEmailSchema,
      role: driveShareRoleSchema,
      notify: z.boolean(),
      message: z.string().trim().max(MAX_SHARE_MESSAGE_LENGTH).optional()
    }),
    z.object({
      action: z.literal('update'),
      fileId: driveFileIdSchema,
      permissionId: drivePermissionIdSchema,
      role: driveShareRoleSchema
    }),
    z.object({
      action: z.literal('remove'),
      fileId: driveFileIdSchema,
      permissionId: drivePermissionIdSchema
    }),
    z.object({ action: z.literal('link'), fileId: driveFileIdSchema, enabled: z.boolean() })
  ]
)

export const openAttachmentRequestSchema: z.ZodType<OpenAttachmentRequest> = z.object({
  emailId: z.uuid(),
  attachmentId: attachmentIdSchema
})

export const activityListRequestSchema: z.ZodType<ActivityListRequest> = z.object({
  app: z.enum(ACTIVITY_APPS).optional(),
  limit: z.int().min(1).max(MAX_ACTIVITY_ENTRIES).optional()
})
