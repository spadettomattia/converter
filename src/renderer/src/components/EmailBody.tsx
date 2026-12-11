import { useEffect, useMemo, useRef } from 'react'

import type { EmailDocument } from '@shared/email'

import { buildEmailFramePage, emailBodyHtml } from '@renderer/lib/email-frame'

const ATTACHED_IMAGES_TITLE = 'Foto allegate'

export type EmailDocumentListener = (frame: HTMLIFrameElement, doc: Document) => () => void

type EmailBodyProps = {
  document: EmailDocument
  testId: string
  onDocument?: EmailDocumentListener
}

function fitHeight(frame: HTMLIFrameElement, doc: Document): void {
  const root = doc.documentElement
  frame.style.height = '0px'
  frame.style.height = `${root.scrollHeight}px`
  const scrollbar = (frame.contentWindow?.innerHeight ?? root.clientHeight) - root.clientHeight
  if (scrollbar > 0) {
    frame.style.height = `${root.scrollHeight + scrollbar}px`
  }
}

function writePage(frame: HTMLIFrameElement, page: string): Document | null {
  const doc = frame.contentDocument
  if (!doc) {
    return null
  }
  doc.open()
  doc.write(page)
  doc.close()
  return doc
}

function AttachedImages({ document }: { document: EmailDocument }): React.JSX.Element | null {
  if (document.attachedImages.length === 0) {
    return null
  }
  return (
    <section aria-label={ATTACHED_IMAGES_TITLE} className="mt-5">
      <h4 className="mb-3 text-sm font-medium text-on-surface-variant">{ATTACHED_IMAGES_TITLE}</h4>
      <ul className="flex flex-col gap-4">
        {document.attachedImages.map((image) => (
          <li key={image.id}>
            <img src={image.src} alt={image.filename} className="max-w-full rounded-md" />
            <p className="mt-1 text-xs text-on-surface-variant">{image.filename}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function EmailBody({ document, testId, onDocument }: EmailBodyProps): React.JSX.Element {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const page = useMemo(() => buildEmailFramePage(emailBodyHtml(document)), [document])

  useEffect(() => {
    const frame = frameRef.current
    const doc = frame ? writePage(frame, page) : null
    if (!frame || !doc) {
      return undefined
    }
    const fit = (): void => fitHeight(frame, doc)
    const observer = new ResizeObserver(fit)
    observer.observe(frame)
    observer.observe(doc.documentElement)
    doc.addEventListener('load', fit, true)
    fit()
    const stopListening = onDocument?.(frame, doc)
    return () => {
      observer.disconnect()
      doc.removeEventListener('load', fit, true)
      stopListening?.()
    }
  }, [page, onDocument])

  return (
    <>
      <iframe
        ref={frameRef}
        title="Testo dell'email"
        data-testid={testId}
        sandbox="allow-same-origin"
        referrerPolicy="no-referrer"
        className="block w-full rounded-md bg-white"
      />
      <AttachedImages document={document} />
    </>
  )
}
