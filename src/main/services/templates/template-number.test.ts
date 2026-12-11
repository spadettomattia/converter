import { describe, expect, it, vi } from 'vitest'

import type { TemplateDefinition } from '../../../shared/template'
import { proposeTemplateNumber, type TemplateNumberDeps } from './template-number'

const ID = '11111111-1111-4111-8111-111111111111'
const NOW = new Date(2026, 11, 11)

function template(numbering?: TemplateDefinition['numbering']): TemplateDefinition {
  return {
    schemaVersion: 1,
    id: ID,
    name: 'ODS',
    pages: [{ width: 595, height: 842, originX: 0, originY: 0, rotation: 0 }],
    fields: [],
    fileNamePattern: 'ODS',
    numbering,
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z'
  }
}

function deps(stored: Awaited<ReturnType<TemplateNumberDeps['getTemplate']>>): TemplateNumberDeps {
  return {
    getTemplate: vi.fn().mockResolvedValue(stored),
    counters: {
      propose: vi.fn().mockResolvedValue({ value: '7-2026', used: ['6-2026'] }),
      markUsed: vi.fn()
    },
    now: () => NOW
  }
}

describe('proposeTemplateNumber', () => {
  it('proposes the next number of a numbered template', async () => {
    const numbering = { fieldId: 'n', pattern: '{n}-{yyyy}', resetYearly: true }
    const number = deps({ ok: true, template: template(numbering), pdf: new Uint8Array() })

    expect(await proposeTemplateNumber(number, ID)).toEqual({
      ok: true,
      value: '7-2026',
      used: ['6-2026']
    })
    expect(number.counters.propose).toHaveBeenCalledWith(ID, numbering, NOW)
  })

  it('says when the template has no numbering or is gone', async () => {
    expect(
      await proposeTemplateNumber(
        deps({ ok: true, template: template(), pdf: new Uint8Array() }),
        ID
      )
    ).toEqual({ ok: false, reason: 'none' })
    expect(await proposeTemplateNumber(deps({ ok: false, reason: 'missing' }), ID)).toEqual({
      ok: false,
      reason: 'missing'
    })
  })
})
