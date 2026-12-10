import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { AttachmentMeta } from '@shared/email'

import { fileAttachmentNames } from '@renderer/lib/format'

import { EmailAttachmentChips } from './EmailAttachmentChips'

function meta(filename: string, inline = false): AttachmentMeta {
  return { id: filename, filename, mimeType: 'application/pdf', size: 1, inline, embedded: false }
}

describe('EmailAttachmentChips', () => {
  it('renders nothing without attachments', () => {
    render(<EmailAttachmentChips names={[]} />)

    expect(screen.queryByTestId('email-attachments')).toBeNull()
  })

  it('shows a chip with the file name and a type icon for each attachment', () => {
    render(<EmailAttachmentChips names={['relazione.pdf', 'foto.jpg']} />)

    const chips = screen.getByTestId('email-attachments')
    expect(within(chips).getByText('relazione.pdf')).toBeInTheDocument()
    expect(within(chips).getByText('foto.jpg')).toBeInTheDocument()
    expect(within(chips).getByText('picture_as_pdf')).toBeInTheDocument()
    expect(within(chips).getByText('image')).toBeInTheDocument()
    expect(within(chips).queryByTestId('attachments-more')).toBeNull()
  })

  it('offers a compact +N chip counting every attachment after the first', () => {
    render(<EmailAttachmentChips names={['a.pdf', 'b.pdf', 'c.pdf', 'd.pdf']} />)

    const compact = within(screen.getByTestId('email-attachments')).getByTestId(
      'attachments-more-compact'
    )
    expect(compact).toHaveTextContent('+3')
  })

  it('has no compact chip for a single attachment', () => {
    render(<EmailAttachmentChips names={['a.pdf']} />)

    expect(screen.queryByTestId('attachments-more-compact')).toBeNull()
  })

  it('shows at most three chips and a +N chip for the rest', () => {
    render(<EmailAttachmentChips names={['a.pdf', 'b.pdf', 'c.pdf', 'd.pdf', 'e.pdf']} />)

    const chips = screen.getByTestId('email-attachments')
    expect(within(chips).getByText('c.pdf')).toBeInTheDocument()
    expect(within(chips).queryByText('d.pdf')).toBeNull()
    expect(within(chips).getByTestId('attachments-more')).toHaveTextContent('+2')
  })
})

describe('fileAttachmentNames', () => {
  it('keeps real attachments and drops inline and unnamed ones', () => {
    const names = fileAttachmentNames([meta('a.pdf'), meta('logo.png', true), meta('')])

    expect(names).toEqual(['a.pdf'])
  })
})
