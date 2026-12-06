import { act, fireEvent, render, screen, within } from '@testing-library/react'

import type { AttachedImage, AttachmentMeta } from '@shared/email'
import type { OpenAttachmentResult } from '@shared/ipc'

import { AttachmentsSection } from '@renderer/components/AttachmentsSection'
import { installMockApi, type MockApi } from '@renderer/test/mock-api'

const IMAGE_SRC = 'data:image/png;base64,AAAA'

function meta(id: string, filename: string, mimeType: string, overrides = {}): AttachmentMeta {
  return { id, filename, mimeType, size: 2048, inline: false, embedded: false, ...overrides }
}

const PDF = meta('att-0', 'fattura.pdf', 'application/pdf')
const PHOTO = meta('att-1', 'foto.png', 'image/png', { embedded: true })
const EXE = meta('att-2', 'setup.exe', 'application/x-msdownload')
const INLINE = meta('att-3', 'logo.png', 'image/png', { inline: true })
const SHEET = meta('att-4', 'dati.xlsx', 'application/vnd.ms-excel')
const WEBP = meta('att-5', 'scatto.webp', 'image/webp')

const IMAGES: ReadonlyArray<AttachedImage> = [{ id: 'att-1', filename: 'foto.png', src: IMAGE_SRC }]

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function renderSection(props: Partial<React.ComponentProps<typeof AttachmentsSection>> = {}): {
  onIncludedChange: ReturnType<typeof vi.fn>
} {
  const onIncludedChange = vi.fn()
  render(
    <AttachmentsSection
      emailId="email-1"
      attachments={[PDF, PHOTO, EXE, INLINE]}
      attachedImages={IMAGES}
      included
      onIncludedChange={onIncludedChange}
      {...props}
    />
  )
  return { onIncludedChange }
}

describe('AttachmentsSection', () => {
  let api: MockApi

  beforeEach(() => {
    api = installMockApi()
  })

  it('shows the switch with the number of file attachments and its supporting text', () => {
    const { onIncludedChange } = renderSection()
    const toggle = screen.getByRole('switch', { name: /Includi i file allegati all'email \(3\)/ })

    expect(toggle).toBeChecked()
    expect(
      screen.getByText(
        "Vengono salvati, allegati all'email o caricati su Drive insieme al documento."
      )
    ).toBeInTheDocument()
    fireEvent.click(toggle)

    expect(onIncludedChange).toHaveBeenCalledWith(false)
  })

  it('reflects an unchecked switch', () => {
    renderSection({ included: false })

    expect(screen.getByRole('switch')).not.toBeChecked()
  })

  it('lists the file attachments, embedded photos included and cid images left out', () => {
    renderSection()

    expect(screen.getByTestId('attachment-row-att-0')).toHaveTextContent('fattura.pdf')
    expect(screen.getByTestId('attachment-row-att-0')).toHaveTextContent('2 KB')
    expect(screen.getByTestId('attachment-row-att-1')).toHaveTextContent('foto.png')
    expect(screen.getByTestId('attachment-row-att-2')).toHaveTextContent('setup.exe')
    expect(screen.queryByTestId('attachment-row-att-3')).not.toBeInTheDocument()
  })

  it('shows an icon for each type of file', () => {
    renderSection({ attachments: [PDF, SHEET, EXE, WEBP] })

    expect(screen.getByTestId('attachment-row-att-0')).toHaveTextContent('picture_as_pdf')
    expect(screen.getByTestId('attachment-row-att-4')).toHaveTextContent('table_chart')
    expect(screen.getByTestId('attachment-row-att-2')).toHaveTextContent('draft')
    expect(screen.getByTestId('attachment-row-att-5')).toHaveTextContent('image')
  })

  it('shortens a long name in the middle and keeps the full name as title', () => {
    const longName = 'estratto-conto-trimestrale-della-banca-2026-versione-finale.pdf'
    renderSection({ attachments: [meta('att-9', longName, 'application/pdf')] })

    const name = screen.getByTestId('attachment-name-att-9')

    expect(name).toHaveAttribute('title', longName)
    expect(name.textContent).toContain('…')
    expect(name.textContent?.endsWith('versione-finale.pdf'.slice(-10))).toBe(true)
  })

  it('shows a rounded thumbnail only for an image that has a preview', () => {
    renderSection({ attachments: [PDF, PHOTO, WEBP] })

    const thumbnail = screen.getByTestId('attachment-thumb-att-1')

    expect(thumbnail).toHaveAttribute('src', IMAGE_SRC)
    expect(thumbnail).toHaveClass('size-12', 'rounded-md')
    expect(screen.queryByTestId('attachment-thumb-att-0')).not.toBeInTheDocument()
    expect(screen.queryByTestId('attachment-thumb-att-5')).not.toBeInTheDocument()
  })

  it('opens a large preview of an image in a dialog and closes it', () => {
    renderSection()

    fireEvent.click(screen.getByTestId('attachment-preview-att-1'))
    const dialog = screen.getByRole('dialog')
    const image = within(dialog).getByRole('img', { name: 'foto.png' })

    expect(dialog).toHaveTextContent('foto.png')
    expect(image).toHaveAttribute('src', IMAGE_SRC)
    expect(image).toHaveClass('object-contain', 'max-h-[80vh]')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Chiudi' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('offers Apri only for allowed types and explains why others stay closed', () => {
    renderSection({ attachments: [PDF, PHOTO, EXE, WEBP] })

    expect(screen.getByTestId('attachment-open-att-0')).toHaveTextContent('Apri')
    expect(screen.queryByTestId('attachment-open-att-1')).not.toBeInTheDocument()
    expect(screen.getByTestId('attachment-preview-att-1')).toHaveTextContent('Anteprima')
    expect(screen.getByTestId('attachment-open-att-5')).toBeInTheDocument()
    expect(screen.queryByTestId('attachment-open-att-2')).not.toBeInTheDocument()
    expect(screen.queryByTestId('attachment-preview-att-2')).not.toBeInTheDocument()
    expect(screen.getByTestId('attachment-row-att-2')).toHaveTextContent(
      'Non si apre da qui per sicurezza'
    )
    expect(screen.getByTestId('attachment-row-att-0')).not.toHaveTextContent('per sicurezza')
  })

  it('asks the main process to open the attachment', async () => {
    renderSection()

    await act(async () => {
      fireEvent.click(screen.getByTestId('attachment-open-att-0'))
    })

    expect(api.openAttachment).toHaveBeenCalledWith({ emailId: 'email-1', attachmentId: 'att-0' })
    expect(screen.queryByTestId('attachment-open-error')).not.toBeInTheDocument()
  })

  it('disables the button while the file is opening', async () => {
    const pending = deferred<OpenAttachmentResult>()
    api.openAttachment.mockReturnValue(pending.promise)
    renderSection()

    await act(async () => {
      fireEvent.click(screen.getByTestId('attachment-open-att-0'))
    })

    expect(screen.getByTestId('attachment-open-att-0')).toBeDisabled()
    expect(screen.getByTestId('attachment-open-att-0')).toHaveAttribute('aria-busy', 'true')
    await act(async () => pending.resolve({ ok: true }))
    expect(screen.getByTestId('attachment-open-att-0')).toBeEnabled()
  })

  it.each<OpenAttachmentResult>([
    { ok: false, reason: 'blocked' },
    { ok: false, reason: 'not-found' },
    { ok: false, reason: 'failed' }
  ])('shows an error banner for %o', async (result) => {
    api.openAttachment.mockResolvedValue(result)
    renderSection()

    await act(async () => {
      fireEvent.click(screen.getByTestId('attachment-open-att-0'))
    })

    expect(screen.getByTestId('attachment-open-error')).toHaveTextContent('fattura.pdf')
  })

  it('shows an error banner when the call rejects', async () => {
    api.openAttachment.mockRejectedValue(new Error('ipc down'))
    renderSection()

    await act(async () => {
      fireEvent.click(screen.getByTestId('attachment-open-att-0'))
    })

    expect(screen.getByTestId('attachment-open-error')).toBeInTheDocument()
  })

  it('dims the rows when the switch is off but keeps them usable', () => {
    renderSection({ included: false })

    expect(screen.getByTestId('attachment-row-att-0')).toHaveAttribute('data-dimmed', 'true')
    expect(screen.getByTestId('attachment-row-att-0')).toHaveClass('opacity-50')
    expect(screen.getByTestId('attachment-open-att-0')).toBeEnabled()
  })

  it('does not dim the rows when the switch is on', () => {
    renderSection()

    expect(screen.getByTestId('attachment-row-att-0')).toHaveAttribute('data-dimmed', 'false')
    expect(screen.getByTestId('attachment-row-att-0')).not.toHaveClass('opacity-50')
  })

  it('says there are no attachments and hides the switch', () => {
    renderSection({ attachments: [INLINE] })

    expect(screen.getByTestId('attachments-empty')).toHaveTextContent(
      'Questa email non ha allegati'
    )
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })
})
