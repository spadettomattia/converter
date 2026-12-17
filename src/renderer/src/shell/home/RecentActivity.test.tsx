import { fireEvent, render, screen, within } from '@testing-library/react'

import type { ActivityEntry } from '@shared/activity'

import { RecentActivity } from './RecentActivity'

const NOW = new Date(2026, 11, 17, 18, 0)

const ENTRIES: ReadonlyArray<ActivityEntry> = [
  {
    id: 'a1',
    app: 'drive',
    kind: 'folder-created',
    at: new Date(2026, 11, 17, 10, 5).toISOString(),
    title: 'Preventivi 2027',
    place: 'Il mio Drive'
  },
  {
    id: 'a2',
    app: 'email',
    kind: 'attachments-uploaded',
    at: new Date(2026, 11, 16, 9, 30).toISOString(),
    title: 'Ordine fornitore',
    count: 3
  },
  {
    id: 'a3',
    app: 'templates',
    kind: 'template-imported',
    at: new Date(2026, 10, 2, 9, 30).toISOString(),
    title: 'Ordine di Servizio'
  }
]

describe('RecentActivity', () => {
  it('groups the entries by day and describes each one', () => {
    render(<RecentActivity entries={ENTRIES} failed={false} now={NOW} onOpen={vi.fn()} />)

    expect(screen.getByRole('heading', { name: 'Oggi' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Ieri' })).toBeInTheDocument()
    const rows = screen.getAllByTestId('activity-row')
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('Preventivi 2027')
    expect(rows[0]).toHaveTextContent('Cartella creata · in Il mio Drive')
    expect(rows[1]).toHaveTextContent('Allegati messi su Drive · 3 elementi')
  })

  it('counts only the last seven days for each tool', () => {
    render(<RecentActivity entries={ENTRIES} failed={false} now={NOW} onOpen={vi.fn()} />)

    expect(screen.getByTestId('activity-count-email')).toHaveTextContent('Email: 1')
    expect(screen.getByTestId('activity-count-drive')).toHaveTextContent('Drive: 1')
    expect(screen.getByTestId('activity-count-templates')).toHaveTextContent('Modelli: 0')
  })

  it('opens the tool an entry comes from', () => {
    const onOpen = vi.fn()
    render(<RecentActivity entries={ENTRIES} failed={false} now={NOW} onOpen={onOpen} />)

    fireEvent.click(screen.getAllByTestId('activity-row')[2])

    expect(onOpen).toHaveBeenCalledWith('templates')
  })

  it('explains what will appear when there is no activity yet', () => {
    render(<RecentActivity entries={[]} failed={false} now={NOW} onOpen={vi.fn()} />)

    expect(screen.getByTestId('activity-empty')).toBeInTheDocument()
    expect(
      within(screen.getByTestId('recent-activity')).queryAllByTestId('activity-row')
    ).toHaveLength(0)
  })
})
