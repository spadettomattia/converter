import { ArrowLeft } from 'lucide-react'
import { useState, type Dispatch } from 'react'

import { ActionPanel } from '@renderer/components/ActionPanel'
import { EmailEditor } from '@renderer/components/editor/EmailEditor'
import { ScreenFooter } from '@renderer/components/ScreenFooter'
import { Button } from '@renderer/components/ui/button'
import { useDocumentExport } from '@renderer/hooks/use-document-export'
import { buildEditorContent } from '@renderer/lib/editor-content'
import {
  selectedReadyFile,
  type AppAction,
  type AppState,
  type ReadyFile
} from '@renderer/state/app-state'

type EditSendScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

type FileEditorProps = {
  file: ReadyFile
  state: AppState
  dispatch: Dispatch<AppAction>
}

function FileEditor({ file, state, dispatch }: FileEditorProps): React.JSX.Element {
  const [initialContent] = useState(
    () => state.drafts[file.key] ?? buildEditorContent(file.document, state.options)
  )

  return (
    <EmailEditor
      initialContent={initialContent}
      onContentChange={(content) => dispatch({ type: 'draft-changed', key: file.key, content })}
    />
  )
}

export function EditSendScreen({ state, dispatch }: EditSendScreenProps): React.JSX.Element {
  const file = selectedReadyFile(state)
  const documentExport = useDocumentExport(file, state)

  return (
    <>
      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_220px] gap-6 p-6">
        {file && <FileEditor key={file.key} file={file} state={state} dispatch={dispatch} />}
        <ActionPanel
          format={state.format}
          onFormatChange={(format) => dispatch({ type: 'format-set', format })}
          onSave={() => void documentExport.save()}
          isSaving={documentExport.isSaving}
          exportOutcome={documentExport.outcome}
        />
      </main>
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
