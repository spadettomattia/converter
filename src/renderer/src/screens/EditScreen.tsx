import { useState, type Dispatch } from 'react'

import { EmailEditor } from '@renderer/components/editor/EmailEditor'
import { StepHeader } from '@renderer/components/StepHeader'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { buildEditorContent } from '@renderer/lib/editor-content'
import {
  selectedReadyFile,
  type AppAction,
  type AppState,
  type ReadyFile
} from '@renderer/state/app-state'

type EditScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

type FileEditorProps = {
  file: ReadyFile
  draft: AppState['drafts'][string] | undefined
  dispatch: Dispatch<AppAction>
}

function FileEditor({ file, draft, dispatch }: FileEditorProps): React.JSX.Element {
  const [initialContent] = useState(() => draft ?? buildEditorContent(file.document))

  return (
    <EmailEditor
      initialContent={initialContent}
      onContentChange={(content) => dispatch({ type: 'draft-changed', key: file.key, content })}
    />
  )
}

function NextButton({ dispatch }: { dispatch: Dispatch<AppAction> }): React.JSX.Element {
  return (
    <Button
      size="lg"
      data-testid="edit-next"
      onClick={() => dispatch({ type: 'email-step-set', step: 'folder' })}
    >
      Avanti: scegli la cartella
      <Icon name="arrow_forward" size={22} />
    </Button>
  )
}

export function EditScreen({ state, dispatch }: EditScreenProps): React.JSX.Element {
  const file = selectedReadyFile(state)

  const backToList = (): void => dispatch({ type: 'email-step-set', step: 'choose' })

  return (
    <>
      <StepHeader
        title="Modifica il testo"
        description="Togli o correggi quello che serve: le modifiche si salvano da sole."
        action={file && <NextButton dispatch={dispatch} />}
        onBackToList={backToList}
      />
      <main className="flex min-h-0 flex-1 flex-col px-7 pt-4 pb-4">
        {file && (
          <FileEditor
            key={file.key}
            file={file}
            draft={state.drafts[file.key]}
            dispatch={dispatch}
          />
        )}
      </main>
    </>
  )
}
