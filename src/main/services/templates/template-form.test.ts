import { describe, expect, it, vi } from 'vitest'

import type { TemplateDefinition } from '../../../shared/template'
import { createFormBuilder, type FormBuilderDeps } from './template-form'

const ID = '11111111-1111-4111-8111-111111111111'
const NOW = new Date(2026, 11, 11)
const NUMBERING = { fieldId: 'numero', pattern: '{n}-{yyyy}', resetYearly: true }
const PDF = new Uint8Array([1, 2])

const TEMPLATE = {
  id: ID,
  name: 'Ordine di Servizio',
  fileNamePattern: 'ODS {n}/{yyyy}',
  numbering: NUMBERING
} as TemplateDefinition

function deps(): FormBuilderDeps {
  return {
    getTemplate: vi.fn().mockResolvedValue({ ok: true, template: TEMPLATE, pdf: new Uint8Array() }),
    fill: vi.fn().mockResolvedValue({ pdf: PDF, overflowFieldIds: [], invalidFieldIds: [] }),
    counters: { propose: vi.fn(), markUsed: vi.fn().mockResolvedValue(true) },
    now: () => NOW,
    logError: vi.fn()
  }
}

describe('createFormBuilder', () => {
  it('fills the template, names the file and marks the number once uploaded', async () => {
    const form = deps()

    const built = await createFormBuilder(form)({ id: ID, values: { numero: ' 7-2026 ' } })

    expect(built).toMatchObject({ fileName: 'ODS 7-2026.pdf', bytes: PDF })
    expect(form.counters.markUsed).not.toHaveBeenCalled()
    await built?.markUsed()
    expect(form.counters.markUsed).toHaveBeenCalledWith(ID, NUMBERING, '7-2026', NOW)
  })

  it('uses the name chosen by the user, cleaned of separators', async () => {
    const built = await createFormBuilder(deps())({ id: ID, values: {} }, 'ODS 7/2026 finale.PDF')

    expect(built?.fileName).toBe('ODS 7-2026 finale.pdf')
  })

  it('logs a number that could not be saved', async () => {
    const form = deps()
    vi.mocked(form.counters.markUsed).mockResolvedValue(false)

    await (await createFormBuilder(form)({ id: ID, values: { numero: '7-2026' } }))?.markUsed()

    expect(form.logError).toHaveBeenCalledTimes(1)
  })

  it('does not mark an empty number', async () => {
    const form = deps()

    await (await createFormBuilder(form)({ id: ID, values: {} }))?.markUsed()

    expect(form.counters.markUsed).not.toHaveBeenCalled()
  })

  it('gives nothing back when the template is gone or cannot be filled', async () => {
    const missing = deps()
    vi.mocked(missing.getTemplate).mockResolvedValue({ ok: false, reason: 'missing' })
    const broken = deps()
    vi.mocked(broken.fill).mockRejectedValue(new Error('bad pdf'))

    expect(await createFormBuilder(missing)({ id: ID, values: {} })).toBeNull()
    expect(await createFormBuilder(broken)({ id: ID, values: {} })).toBeNull()
    expect(broken.logError).toHaveBeenCalledTimes(1)
  })
})
