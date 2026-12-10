import { z } from 'zod'

import {
  MAX_TEMPLATE_FIELD_LABEL_LENGTH,
  MAX_TEMPLATE_FIELD_LINES,
  MAX_TEMPLATE_FIELDS,
  MAX_TEMPLATE_FIXED_VALUE_LENGTH,
  MAX_TEMPLATE_FONT_SIZE,
  MAX_TEMPLATE_NAME_LENGTH,
  MAX_TEMPLATE_PAGE_POINTS,
  MAX_TEMPLATE_PAGES,
  MAX_TEMPLATE_PATTERN_LENGTH,
  MIN_TEMPLATE_FONT_SIZE
} from '../../../shared/limits'
import {
  TEMPLATE_ALIGNMENTS,
  TEMPLATE_DATE_FORMATS,
  TEMPLATE_FIELD_TYPES,
  TEMPLATE_PREFILL_KINDS,
  TEMPLATE_ROTATIONS,
  TEMPLATE_SCHEMA_VERSION,
  type TemplateDefinition,
  type TemplateField,
  type TemplatePage
} from '../../../shared/template'

export const TEMPLATE_FIELD_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]{0,39}$/

const CONTROL_CHARACTERS = /\p{Cc}/u
const PAGE_EDGE_TOLERANCE = 0.01

const plainText = (maxLength: number): z.ZodString =>
  z
    .string()
    .trim()
    .min(1)
    .max(maxLength)
    .refine((value) => !CONTROL_CHARACTERS.test(value))

const pointSchema = z.number().finite().min(0).max(MAX_TEMPLATE_PAGE_POINTS)
const fontSizeSchema = z.number().finite().min(MIN_TEMPLATE_FONT_SIZE).max(MAX_TEMPLATE_FONT_SIZE)

const originSchema = z
  .number()
  .finite()
  .min(-MAX_TEMPLATE_PAGE_POINTS)
  .max(MAX_TEMPLATE_PAGE_POINTS)

const pageSchema = z.object({
  width: pointSchema.positive(),
  height: pointSchema.positive(),
  originX: originSchema,
  originY: originSchema,
  rotation: z.union(TEMPLATE_ROTATIONS.map((rotation) => z.literal(rotation)))
})

const prefillSchema = z.union([
  z.object({ kind: z.enum(TEMPLATE_PREFILL_KINDS) }),
  z.object({ kind: z.literal('fixed'), value: z.string().max(MAX_TEMPLATE_FIXED_VALUE_LENGTH) })
])

const fieldSchema = z
  .object({
    id: z.string().regex(TEMPLATE_FIELD_ID_PATTERN),
    label: plainText(MAX_TEMPLATE_FIELD_LABEL_LENGTH),
    type: z.enum(TEMPLATE_FIELD_TYPES),
    page: z
      .number()
      .int()
      .min(0)
      .max(MAX_TEMPLATE_PAGES - 1),
    rect: z.object({
      x: pointSchema,
      y: pointSchema,
      width: pointSchema.positive(),
      height: pointSchema.positive()
    }),
    fontSize: fontSizeSchema,
    minFontSize: fontSizeSchema,
    align: z.enum(TEMPLATE_ALIGNMENTS),
    lines: z.number().int().min(1).max(MAX_TEMPLATE_FIELD_LINES).optional(),
    dateFormat: z.enum(TEMPLATE_DATE_FORMATS).optional(),
    prefill: prefillSchema.optional(),
    required: z.boolean()
  })
  .refine((field) => field.minFontSize <= field.fontSize)
  .refine((field) => field.lines === undefined || field.type === 'multiline')
  .refine((field) => field.dateFormat === undefined || field.type === 'date')

const definitionSchema = z
  .object({
    schemaVersion: z.literal(TEMPLATE_SCHEMA_VERSION),
    id: z.uuid(),
    name: plainText(MAX_TEMPLATE_NAME_LENGTH),
    pages: z.array(pageSchema).min(1).max(MAX_TEMPLATE_PAGES),
    fields: z.array(fieldSchema).max(MAX_TEMPLATE_FIELDS),
    fileNamePattern: plainText(MAX_TEMPLATE_PATTERN_LENGTH),
    numbering: z
      .object({
        fieldId: z.string().regex(TEMPLATE_FIELD_ID_PATTERN),
        pattern: plainText(MAX_TEMPLATE_PATTERN_LENGTH),
        resetYearly: z.boolean()
      })
      .optional(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime()
  })
  .refine(({ fields, pages }) => fields.every((field) => fitsOnPage(field, pages)))
  .refine(({ fields }) => new Set(fields.map((field) => field.id)).size === fields.length)
  .refine(
    ({ fields, numbering }) =>
      numbering === undefined || fields.some((field) => field.id === numbering.fieldId)
  )

function fitsOnPage(field: TemplateField, pages: ReadonlyArray<TemplatePage>): boolean {
  const page = pages[field.page]
  return (
    page !== undefined &&
    field.rect.x + field.rect.width <= page.width + PAGE_EDGE_TOLERANCE &&
    field.rect.y + field.rect.height <= page.height + PAGE_EDGE_TOLERANCE
  )
}

export function parseTemplateDefinition(input: unknown): TemplateDefinition | null {
  const parsed = definitionSchema.safeParse(input)
  return parsed.success ? (parsed.data as TemplateDefinition) : null
}
