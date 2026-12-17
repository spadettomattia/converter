import { useEffect, type Dispatch } from 'react'

import type { EmailDocument } from '@shared/email'
import type { TemplateDefinition, TemplateNumberResult } from '@shared/template'

import { prefillValues } from '@renderer/lib/template-prefill'
import type { AppAction, FillDraft, FillNumber } from '@renderer/state/app-state'

export type FillStart = { readonly document: EmailDocument | null }

const NO_NUMBER: TemplateNumberResult = { ok: false, reason: 'failed' }

async function proposedNumber(template: TemplateDefinition): Promise<FillNumber | undefined> {
  const numbering = template.numbering
  if (!numbering) {
    return undefined
  }
  const result = await window.api.proposeTemplateNumber({ id: template.id }).catch(() => NO_NUMBER)
  return result.ok
    ? { fieldId: numbering.fieldId, proposed: result.value, used: result.used }
    : undefined
}

export function useStartFill(
  key: string,
  start: FillStart | null,
  fill: FillDraft | undefined,
  template: TemplateDefinition | null,
  dispatch: Dispatch<AppAction>
): void {
  const startedId = fill?.templateId
  useEffect(() => {
    if (!template || !start || startedId === template.id) {
      return undefined
    }
    let cancelled = false
    void proposedNumber(template).then((number) => {
      if (cancelled) {
        return
      }
      const values = prefillValues(template, start.document, new Date())
      dispatch({
        type: 'fill-started',
        key,
        templateId: template.id,
        values: number ? { ...values, [number.fieldId]: number.proposed } : values,
        number
      })
    })
    return () => {
      cancelled = true
    }
  }, [template, startedId, key, start, dispatch])
}
