import { useCallback, useEffect, useRef, useState } from 'react'

import type { TemplateDefinition } from '@shared/template'

export type AutosaveStatus = 'saved' | 'failed'

export type TemplateAutosave = {
  readonly status: AutosaveStatus
  readonly flush: () => Promise<void>
}

const SAVE_DELAY_MS = 400

function save(template: TemplateDefinition): Promise<boolean> {
  return window.api
    .saveTemplate({ template })
    .then((result) => result.ok)
    .catch(() => false)
}

export function useTemplateAutosave(
  template: TemplateDefinition,
  canSave: boolean
): TemplateAutosave {
  const [failed, setFailed] = useState(false)
  const [saved, setSaved] = useState(template)
  const lastSaved = useRef(template)
  const pending = useRef<TemplateDefinition | null>(null)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const mounted = useRef(true)

  const enqueue = useCallback((next: TemplateDefinition): Promise<void> => {
    queue.current = queue.current.then(async () => {
      const ok = await save(next)
      if (ok) {
        lastSaved.current = next
      }
      if (mounted.current) {
        setFailed(!ok)
        if (ok) {
          setSaved(next)
        }
      }
    })
    return queue.current
  }, [])

  const flush = useCallback((): Promise<void> => {
    const next = pending.current
    pending.current = null
    return next ? enqueue(next) : queue.current
  }, [enqueue])

  useEffect(() => {
    if (template === lastSaved.current || !canSave) {
      pending.current = null
      return
    }
    pending.current = template
    const timer = window.setTimeout(() => void flush(), SAVE_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [template, canSave, flush])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      void flush()
    }
  }, [flush])

  return { status: failed && template !== saved ? 'failed' : 'saved', flush }
}
