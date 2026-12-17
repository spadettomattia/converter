import { useState, type Dispatch } from 'react'

import { EmailEditor } from '@renderer/apps/email/components/editor/EmailEditor'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { buildEditorContent } from '@renderer/lib/editor-content'
import { TopAppBar } from '@renderer/shell/TopAppBar'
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
  draft: AppState['email']['drafts'][string] | undefined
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

  return (
    <>
      <TopAppBar
        title="Modifica il testo"
        description="Togli o correggi quello che serve: le modifiche si salvano da sole."
        actions={file && <NextButton dispatch={dispatch} />}
      />
      <main className="flex min-h-0 flex-1 flex-col px-7 pt-4 pb-4">
        {file && (
          <FileEditor
            key={file.key}
            file={file}
            draft={state.email.drafts[file.key]}
            dispatch={dispatch}
          />
        )}
      </main>
    </>
  )
}
