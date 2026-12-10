import { useState } from 'react'

import type { TemplateSummary } from '@shared/template'

import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Dialog, DialogContent } from '@renderer/components/ui/dialog'
import { GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'

type RemoveTemplateDialogProps = {
  template: TemplateSummary
  remove: (id: string) => Promise<boolean>
  onClose: () => void
  onRemoved: () => void
}

export function RemoveTemplateDialog({
  template,
  remove,
  onClose,
  onRemoved
}: RemoveTemplateDialogProps): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function confirm(): Promise<void> {
    setBusy(true)
    setFailed(false)
    const removed = await remove(template.id)
    setBusy(false)
    if (!removed) {
      setFailed(true)
      return
    }
    onRemoved()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        title="Eliminare il modello?"
        icon="delete"
        description={`«${template.name}» e i campi che hai disegnato spariranno da questo computer. I moduli già messi su Drive restano dove sono.`}
        data-testid="template-remove-dialog"
        actions={
          <>
            <Button variant="text" disabled={busy} onClick={onClose}>
              Annulla
            </Button>
            <Button
              variant="destructive"
              data-testid="template-remove-confirm"
              disabled={busy}
              onClick={() => void confirm()}
            >
              Elimina
            </Button>
          </>
        }
      >
        {failed && <Banner data-testid="template-remove-error">{GENERIC_ERROR_MESSAGE}</Banner>}
      </DialogContent>
    </Dialog>
  )
}
