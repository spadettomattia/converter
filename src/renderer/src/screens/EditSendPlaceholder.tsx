import { ArrowLeft } from 'lucide-react'
import type { Dispatch } from 'react'

import { ScreenFooter } from '@renderer/components/ScreenFooter'
import { Button } from '@renderer/components/ui/button'
import type { AppAction } from '@renderer/state/app-state'

export function EditSendPlaceholder({
  dispatch
}: {
  dispatch: Dispatch<AppAction>
}): React.JSX.Element {
  return (
    <>
      <main className="flex-1 p-6" data-testid="edit-send-placeholder" />
      <ScreenFooter
        start={
          <Button variant="outline" onClick={() => dispatch({ type: 'step-set', step: 'convert' })}>
            <ArrowLeft />
            Indietro
          </Button>
        }
      >
        {null}
      </ScreenFooter>
    </>
  )
}
