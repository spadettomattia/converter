import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { TemplateDefinition, TemplateField } from '@shared/template'

import { TemplateSettings } from '@renderer/apps/templates/components/TemplateSettings'
import type { EditorAction } from '@renderer/lib/template-editor'

const field = (id: string, label: string): TemplateField => ({
  id,
  label,
  type: 'text',
  page: 0,
  rect: { x: 0, y: 0, width: 100, height: 20 },
  fontSize: 11,
  minFontSize: 7,
  align: 'left',
  required: false
})

const TEMPLATE: TemplateDefinition = {
  schemaVersion: 1,
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Ordine di Servizio',
  pages: [{ width: 595, height: 842, originX: 0, originY: 0, rotation: 0 }],
  fields: [field('capo', 'Capo servizio'), field('numero', 'N°')],
  fileNamePattern: 'ODS {campo:capo}',
  createdAt: '2026-12-10T10:00:00.000Z',
  updatedAt: '2026-12-10T10:00:00.000Z'
}

function renderSettings(template: TemplateDefinition = TEMPLATE): ReturnType<typeof vi.fn> {
  const dispatch = vi.fn<(action: EditorAction) => void>()
  render(
    <TemplateSettings
      template={template}
      problems={{ name: false, fileName: false, numbering: false, fieldIds: [] }}
      isDefault={false}
      onDefaultChange={() => undefined}
      dispatch={dispatch}
    />
  )
  return dispatch
}

describe('TemplateSettings', () => {
  it('numbers the forms in the field that looks like a number, with three digits and the year', () => {
    const dispatch = renderSettings()

    fireEvent.click(screen.getByTestId('template-numbering-on'))

    expect(dispatch).toHaveBeenCalledWith({
      type: 'template-changed',
      changes: { numbering: { fieldId: 'numero', pattern: '{n:3}/{yyyy}', resetYearly: true } }
    })
  })

  it('shows the file name with the form number and builds it from pieces', () => {
    const numbered = {
      ...TEMPLATE,
      numbering: { fieldId: 'numero', pattern: '{n:3}/{yyyy}', resetYearly: true }
    }
    const dispatch = renderSettings(numbered)
    const year = new Date().getFullYear()

    expect(screen.getByTestId('template-file-name-example')).toHaveTextContent(
      'ODS Capo servizio.pdf'
    )
    fireEvent.click(screen.getByTestId('file-name-add-number'))
    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'template-changed',
      changes: { fileNamePattern: 'ODS {campo:capo} {campo:numero}' }
    })
    expect(screen.getByTestId('template-numbering-example')).toHaveTextContent(`007/${year}`)

    fireEvent.click(screen.getByTestId('file-name-remove-0'))
    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'template-changed',
      changes: { fileNamePattern: '{campo:capo}' }
    })
  })

  it('removes the last piece with backspace in the empty name field', () => {
    const dispatch = renderSettings()

    fireEvent.keyDown(screen.getByTestId('file-name-text'), { key: 'Backspace' })

    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'template-changed',
      changes: { fileNamePattern: 'ODS' }
    })
  })

  it('keeps the text being written when a piece is added after it', () => {
    const dispatch = renderSettings()

    fireEvent.change(screen.getByTestId('file-name-text'), { target: { value: 'del' } })
    fireEvent.click(screen.getByTestId('file-name-add-year'))

    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'template-changed',
      changes: { fileNamePattern: 'ODS {campo:capo} del {yyyy}' }
    })
  })

  it('adds a fixed text to the name', () => {
    const dispatch = renderSettings()

    fireEvent.change(screen.getByTestId('file-name-text'), { target: { value: 'Verbale' } })
    fireEvent.keyDown(screen.getByTestId('file-name-text'), { key: 'Enter' })

    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'template-changed',
      changes: { fileNamePattern: 'ODS {campo:capo} Verbale' }
    })
  })
})
