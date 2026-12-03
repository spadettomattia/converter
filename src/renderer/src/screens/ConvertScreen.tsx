import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { Dispatch } from 'react'

import { EmailPreview } from '@renderer/components/EmailPreview'
import { FormatChoice } from '@renderer/components/FormatChoice'
import { ScreenFooter } from '@renderer/components/ScreenFooter'
import { Button } from '@renderer/components/ui/button'
import { Checkbox } from '@renderer/components/ui/checkbox'
import {
  selectedReadyFile,
  type AppAction,
  type AppState,
  type ConversionOptions
} from '@renderer/state/app-state'

type ConvertScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

type OptionRowProps = {
  id: string
  label: string
  option: keyof ConversionOptions
  state: AppState
  dispatch: Dispatch<AppAction>
}

function OptionRow({ id, label, option, state, dispatch }: OptionRowProps): React.JSX.Element {
  return (
    <div className="flex items-center gap-3 py-1">
      <Checkbox
        id={id}
        checked={state.options[option]}
        onCheckedChange={(checked) =>
          dispatch({ type: 'option-set', option, value: checked === true })
        }
      />
      <label htmlFor={id} className="text-sm">
        {label}
      </label>
    </div>
  )
}

export function ConvertScreen({ state, dispatch }: ConvertScreenProps): React.JSX.Element {
  const file = selectedReadyFile(state)

  return (
    <>
      <main className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 lg:grid-cols-2">
        {file && <EmailPreview document={file.document} />}
        <section className="flex flex-col gap-4">
          <h2 className="text-base font-semibold text-balance">In che formato vuoi convertirla?</h2>
          <FormatChoice
            value={state.format}
            onChange={(format) => dispatch({ type: 'format-set', format })}
          />
          <div className="space-y-1">
            <OptionRow
              id="option-attachments"
              label="Includi gli allegati nel documento"
              option="includeAttachments"
              state={state}
              dispatch={dispatch}
            />
            <OptionRow
              id="option-header"
              label="Mostra intestazione (mittente, data)"
              option="showHeader"
              state={state}
              dispatch={dispatch}
            />
          </div>
        </section>
      </main>
      <ScreenFooter
        start={
          <Button variant="outline" onClick={() => dispatch({ type: 'step-set', step: 'import' })}>
            <ArrowLeft />
            Indietro
          </Button>
        }
      >
        <Button onClick={() => dispatch({ type: 'step-set', step: 'edit-send' })}>
          Converti e modifica
          <ArrowRight />
        </Button>
      </ScreenFooter>
    </>
  )
}
