import { Button } from '@renderer/components/ui/button'
import { Chip } from '@renderer/components/ui/chip'
import { Dialog, DialogContent } from '@renderer/components/ui/dialog'

import { DriveSection, MoreSection, ProblemsSection, UploadSection } from './GuideSections'
import { MailSection } from './MailSection'

type GuideDialogProps = {
  open: boolean
  onClose: () => void
}

const PARTS: ReadonlyArray<{ readonly id: string; readonly label: string }> = [
  { id: 'guide-mail', label: '1. La tua posta' },
  { id: 'guide-drive', label: '2. Collega Google Drive' },
  { id: 'guide-upload', label: "3. Metti un'email su Drive" },
  { id: 'guide-more', label: 'Altre cose che puoi fare' },
  { id: 'guide-problems', label: 'Se qualcosa non va' }
]

function showPart(id: string): void {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

export function GuideDialog({ open, onClose }: GuideDialogProps): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        title="Guida a Converti"
        icon="help"
        description="Dall'email nella tua casella al documento su Google Drive, un passo alla volta."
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
        <div className="px-2 pb-4">
          <MailSection />
          <DriveSection />
          <UploadSection />
          <MoreSection />
          <ProblemsSection />
        </div>
      </DialogContent>
    </Dialog>
  )
}
