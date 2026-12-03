import { ArrowRight } from 'lucide-react'
import { useState, type Dispatch } from 'react'

import { DropZone } from '@renderer/components/DropZone'
import { FileList } from '@renderer/components/FileList'
import { ScreenFooter } from '@renderer/components/ScreenFooter'
import { Button } from '@renderer/components/ui/button'
import { useEmlImport } from '@renderer/hooks/use-eml-import'
import { isReady, type AppAction, type AppState } from '@renderer/state/app-state'

type ImportScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

export function ImportScreen({ state, dispatch }: ImportScreenProps): React.JSX.Element {
  const { importFiles, browseFiles } = useEmlImport(dispatch)
  const [showEmptyHint, setShowEmptyHint] = useState(false)

  function handleRemove(key: string): void {
    const target = state.files.find((file) => file.key === key)
    dispatch({ type: 'file-removed', key })
    if (target && isReady(target)) {
      void window.api.removeEmail(target.emailId).catch(() => undefined)
    }
  }

  function handleContinue(): void {
    if (!state.files.some(isReady)) {
      setShowEmptyHint(true)
      return
    }
    setShowEmptyHint(false)
    dispatch({ type: 'convert-opened' })
  }

  return (
    <>
      <main className="flex-1 space-y-6 overflow-y-auto p-6">
        <DropZone
          onFilesDropped={(files) => void importFiles(files)}
          onBrowse={() => void browseFiles()}
        />
        <FileList
          files={state.files}
          selectedKey={state.selectedKey}
          onSelect={(key) => dispatch({ type: 'file-selected', key })}
          onRemove={handleRemove}
        />
      </main>
      <ScreenFooter
        start={
          showEmptyHint &&
          !state.files.some(isReady) && (
            <p role="alert" className="text-sm text-warning">
              Importa almeno un file .eml valido.
            </p>
          )
        }
      >
        <Button onClick={handleContinue}>
          Continua
          <ArrowRight />
        </Button>
      </ScreenFooter>
    </>
  )
}
