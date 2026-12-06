import { Button } from '@renderer/components/ui/button'
import { Dialog, DialogContent } from '@renderer/components/ui/dialog'

type ImagePreviewDialogProps = {
  name: string
  src: string
  onClose: () => void
}

export function ImagePreviewDialog({
  name,
  src,
  onClose
}: ImagePreviewDialogProps): React.JSX.Element {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={name}
        className="w-[min(900px,calc(100vw-48px))]"
        actions={
          <Button variant="text" size="lg" data-testid="attachment-preview-close" onClick={onClose}>
            Chiudi
          </Button>
        }
      >
        <img
          src={src}
          alt={name}
          data-testid="attachment-preview-image"
          className="mx-auto max-h-[80vh] max-w-full object-contain"
        />
      </DialogContent>
    </Dialog>
  )
}
