export const TEMPLATE_SCHEMA_VERSION = 1

export const TEMPLATE_FIELD_TYPES = ['text', 'multiline', 'date', 'number', 'checkbox'] as const
export type TemplateFieldType = (typeof TEMPLATE_FIELD_TYPES)[number]

export const TEMPLATE_ALIGNMENTS = ['left', 'center', 'right'] as const
export type TemplateAlignment = (typeof TEMPLATE_ALIGNMENTS)[number]

export const TEMPLATE_DATE_FORMATS = ['dd/MM/yyyy', 'dd', 'MM', 'yy', 'yyyy'] as const
export type TemplateDateFormat = (typeof TEMPLATE_DATE_FORMATS)[number]

export function isPartialDate(format: TemplateDateFormat | undefined): boolean {
  return format !== undefined && format !== 'dd/MM/yyyy'
}

export const TEMPLATE_PREFILL_KINDS = [
  'today',
  'email-date',
  'email-subject',
  'email-from',
  'email-text',
  'counter'
] as const
export type TemplatePrefillKind = (typeof TEMPLATE_PREFILL_KINDS)[number]

export type TemplatePrefill =
  { readonly kind: TemplatePrefillKind } | { readonly kind: 'fixed'; readonly value: string }

export type TemplateRect = {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export const TEMPLATE_ROTATIONS = [0, 90, 180, 270] as const
export type TemplateRotation = (typeof TEMPLATE_ROTATIONS)[number]

export type TemplatePage = {
  readonly width: number
  readonly height: number
  readonly originX: number
  readonly originY: number
  readonly rotation: TemplateRotation
}

export type TemplateField = {
  readonly id: string
  readonly label: string
  readonly type: TemplateFieldType
  readonly page: number
  readonly rect: TemplateRect
  readonly fontSize: number
  readonly minFontSize: number
  readonly align: TemplateAlignment
  readonly lines?: number
  readonly dateFormat?: TemplateDateFormat
  readonly prefill?: TemplatePrefill
  readonly required: boolean
}

export type TemplateNumbering = {
  readonly fieldId: string
  readonly pattern: string
  readonly resetYearly: boolean
}

export type TemplateDefinition = {
  readonly schemaVersion: typeof TEMPLATE_SCHEMA_VERSION
  readonly id: string
  readonly name: string
  readonly pages: ReadonlyArray<TemplatePage>
  readonly fields: ReadonlyArray<TemplateField>
  readonly fileNamePattern: string
  readonly numbering?: TemplateNumbering
  readonly createdAt: string
  readonly updatedAt: string
}

export type TemplateSummary = {
  readonly id: string
  readonly name: string
  readonly pageCount: number
  readonly fieldCount: number
  readonly updatedAt: string
}

export type TemplateImportFailureReason =
  'cancelled' | 'not-pdf' | 'too-large' | 'encrypted' | 'too-many-pages' | 'unreadable' | 'failed'

export type TemplateImportResult =
  | { readonly ok: true; readonly template: TemplateDefinition }
  | { readonly ok: false; readonly reason: TemplateImportFailureReason }

export type TemplateListResult =
  | { readonly ok: true; readonly templates: ReadonlyArray<TemplateSummary> }
  | { readonly ok: false; readonly reason: 'failed' }

export type TemplateGetResult =
  | { readonly ok: true; readonly template: TemplateDefinition; readonly pdf: Uint8Array }
  | { readonly ok: false; readonly reason: 'missing' | 'invalid' | 'failed' }

export type TemplateSaveResult =
  | { readonly ok: true; readonly template: TemplateDefinition }
  | { readonly ok: false; readonly reason: 'missing' | 'invalid' | 'failed' }

export type TemplatePreviewResult =
  | {
      readonly ok: true
      readonly pdf: Uint8Array
      readonly overflowFieldIds: ReadonlyArray<string>
      readonly invalidFieldIds: ReadonlyArray<string>
    }
  | { readonly ok: false; readonly reason: 'missing' | 'invalid' | 'failed' }

export type TemplateRemoveResult =
  { readonly ok: true } | { readonly ok: false; readonly reason: 'missing' | 'invalid' | 'failed' }

export type TemplateImportFile = {
  readonly name: string
  readonly data: Uint8Array
}

export type TemplateFileRequest = {
  readonly name: string
  readonly data: Uint8Array
}

export type TemplateIdRequest = {
  readonly id: string
}

export type TemplateSaveRequest = {
  readonly template: TemplateDefinition
}

export type TemplateNumberProposal = {
  readonly value: string
  readonly used: ReadonlyArray<string>
}

export type TemplateNumberResult =
  | ({ readonly ok: true } & TemplateNumberProposal)
  | { readonly ok: false; readonly reason: 'missing' | 'none' | 'failed' }

export type TemplateFillRequest = {
  readonly id: string
  readonly values: TemplateValues
}

export type TemplateValue = string | boolean

export type TemplateValues = Readonly<Record<string, TemplateValue>>
