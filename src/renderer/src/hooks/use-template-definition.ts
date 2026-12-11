import { useEffect, useState } from 'react'

import type { TemplateDefinition } from '@shared/template'

export type TemplateDefinitionLoad =
  | { readonly status: 'idle' }
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | { readonly status: 'ready'; readonly template: TemplateDefinition }

type Loaded = {
  readonly id: string
  readonly load: TemplateDefinitionLoad
}

const LOADING: TemplateDefinitionLoad = { status: 'loading' }
const FAILED: TemplateDefinitionLoad = { status: 'failed' }

export function useTemplateDefinition(id: string | null): TemplateDefinitionLoad {
  const [loaded, setLoaded] = useState<Loaded | null>(null)

  useEffect(() => {
    if (!id) {
      return undefined
    }
    let cancelled = false
    void window.api
      .getTemplate({ id })
      .then((result): TemplateDefinitionLoad =>
        result.ok ? { status: 'ready', template: result.template } : FAILED
      )
      .catch(() => FAILED)
      .then((load) => {
        if (!cancelled) {
          setLoaded({ id, load })
        }
      })
    return () => {
      cancelled = true
    }
  }, [id])

  if (!id) {
    return { status: 'idle' }
  }
  return loaded?.id === id ? loaded.load : LOADING
}
