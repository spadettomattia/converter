import type { TemplateGetResult, TemplateNumberResult } from '../../../shared/template'
import type { CounterStore } from './counter-store'

export type TemplateNumberDeps = {
  readonly getTemplate: (id: string) => Promise<TemplateGetResult>
  readonly counters: CounterStore
  readonly now: () => Date
}

export async function proposeTemplateNumber(
  deps: TemplateNumberDeps,
  id: string
): Promise<TemplateNumberResult> {
  const stored = await deps.getTemplate(id)
  if (!stored.ok) {
    return { ok: false, reason: stored.reason === 'missing' ? 'missing' : 'failed' }
  }
  const numbering = stored.template.numbering
  if (!numbering) {
    return { ok: false, reason: 'none' }
  }
  return { ok: true, ...(await deps.counters.propose(id, numbering, deps.now())) }
}
