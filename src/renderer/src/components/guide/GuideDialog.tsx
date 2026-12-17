import { useEffect } from 'react'

import { Button } from '@renderer/components/ui/button'
import { Chip } from '@renderer/components/ui/chip'
import { Dialog, DialogContent } from '@renderer/components/ui/dialog'

import { DriveSection, MoreSection, ProblemsSection, UploadSection } from './GuideSections'
import { FormsSection, ViewSection } from './GuideToolSections'
import { MailSection } from './MailSection'
import type { MailClientId } from './mail-clients'

type GuideDialogProps = {
  open: boolean
  onClose: () => void
  initialSection?: string
  initialClient?: MailClientId | null
}

const PARTS: ReadonlyArray<{ readonly id: string; readonly label: string }> = [
  { id: 'guide-mail', label: '1. La tua posta' },
  { id: 'guide-drive', label: '2. Collega Google Drive' },
  { id: 'guide-upload', label: "3. Metti un'email su Drive" },
  { id: 'guide-view', label: '4. Guarda e stampa' },
  { id: 'guide-forms', label: '5. Compila un modulo' },
  { id: 'guide-more', label: 'Altre cose che puoi fare' },
  { id: 'guide-problems', label: 'Se qualcosa non va' }
]

function showPart(id: string): void {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function ScrollToSection({ id }: { id: string }): null {
  useEffect(() => {
    document.getElementById(id)?.scrollIntoView({ block: 'start' })
  }, [id])
  return null
}

export function GuideDialog({
  open,
  onClose,
  initialSection,
  initialClient
}: GuideDialogProps): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        title="Guida a Converti"
        icon="help"
        description="Email, Google Drive e modelli: come si usa Converti, un passo alla volta."
        data-testid="guide-dialog"
        className="h-[calc(100vh-48px-env(titlebar-area-height,0px))] w-[1000px]"
        actions={
          <Button size="lg" data-testid="guide-close" onClick={onClose}>
            Chiudi
          </Button>
        }
      >
        <nav aria-label="Parti della guida" className="flex flex-wrap justify-center gap-2">
          {PARTS.map((part) => (
            <Chip key={part.id} onClick={() => showPart(part.id)}>
              {part.label}
            </Chip>
          ))}
        </nav>
        {initialSection && <ScrollToSection id={initialSection} />}
        <div className="px-2 pb-4">
          <MailSection initialClient={initialClient} />
          <DriveSection />
          <UploadSection />
          <ViewSection />
          <FormsSection />
          <MoreSection />
          <ProblemsSection />
        </div>
      </DialogContent>
    </Dialog>
  )
}
