import { formFileBase } from '../../../shared/form-file-name'
import type { TemplateFillRequest } from '../../../shared/template'
import { safeFileName } from '../document/file-name'
import type { CounterStore } from './counter-store'
import type { TemplatePreviewDeps } from './template-preview'

export type FormBuilderDeps = Omit<TemplatePreviewDeps, 'now'> & {
  readonly counters: CounterStore
  readonly now: () => Date
}

export type BuiltForm = {
  readonly fileName: string
  readonly bytes: Uint8Array
  readonly markUsed: () => Promise<void>
}

export type FormBuilder = (
  request: TemplateFillRequest,
  fileName?: string
) => Promise<BuiltForm | null>

const PDF_EXTENSION = /\.pdf$/i

export function createFormBuilder(deps: FormBuilderDeps): FormBuilder {
  return async ({ id, values }, chosenName) => {
    const stored = await deps.getTemplate(id)
    if (!stored.ok) {
      return null
    }
    const { template } = stored
    const now = deps.now()
    try {
      const filled = await deps.fill({ template, pdf: stored.pdf, values })
      const number = template.numbering ? values[template.numbering.fieldId] : undefined
      const written = typeof number === 'string' ? number.trim() : ''
      return {
        fileName: `${safeFileName(chosenName?.replace(PDF_EXTENSION, '').replace(/[\\/]/g, '-') ?? formFileBase(template, values, now), template.name)}.pdf`,
        bytes: filled.pdf,
        markUsed: async () => {
          if (template.numbering && written) {
            const saved = await deps.counters.markUsed(id, template.numbering, written, now)
            if (!saved) {
              deps.logError(new Error(`A number of template ${id} was not saved`))
            }
          }
        }
      }
    } catch (error) {
      deps.logError(error)
      return null
    }
  }
}
