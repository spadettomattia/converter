import { useState, type Dispatch } from 'react'

import { EmailEditor } from '@renderer/components/editor/EmailEditor'
import { ScreenFooter } from '@renderer/components/ScreenFooter'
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

export function EditScreen({ state, dispatch }: EditScreenProps): React.JSX.Element {
  const file = selectedReadyFile(state)
  const subject = file ? file.document.subject || file.name : ''

  return (
    <>
      <main className="flex min-h-0 flex-1 flex-col px-7 pt-5 pb-4">
        <h2 className="text-[30px] leading-tight font-semibold tracking-tight text-balance">
          Modifica «{subject}»
        </h2>
        <p className="mt-1.5 mb-4 text-base text-on-surface-variant">
          Togli o correggi quello che serve. Poi premi <b>Avanti</b> e scegli la cartella.
        </p>
        {file && (
          <FileEditor
            key={file.key}
            file={file}
            draft={state.drafts[file.key]}
            dispatch={dispatch}
          />
        )}
      </main>
      <ScreenFooter
        start={
          <>
            <Button
              variant="text"
              size="lg"
              data-testid="edit-back"
              onClick={() => dispatch({ type: 'email-step-set', step: 'choose' })}
            >
              <Icon name="arrow_back" size={20} />
              Indietro
            </Button>
            <span className="text-sm text-on-surface-variant">Le modifiche si salvano da sole</span>
          </>
        }
      >
        <Button
          size="xl"
          data-testid="edit-next"
          onClick={() => dispatch({ type: 'email-step-set', step: 'folder' })}
        >
          Avanti: scegli la cartella
          <Icon name="arrow_forward" size={22} />
        </Button>
      </ScreenFooter>
    </>
  )
}
