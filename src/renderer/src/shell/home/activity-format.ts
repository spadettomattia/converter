import type { ActivityApp, ActivityEntry, ActivityKind } from '@shared/activity'

export const ACTIVITY_KIND_LABELS: Readonly<Record<ActivityKind, string>> = {
  'document-exported': 'Documento creato',
  'email-uploaded': 'Email messa su Drive',
  'attachments-uploaded': 'Allegati messi su Drive',
  'file-uploaded': 'File caricato su Drive',
  'folder-created': 'Cartella creata',
  'item-renamed': 'Rinominato',
  'item-trashed': 'Spostato nel cestino',
  'sharing-changed': 'Condivisione cambiata',
  'form-uploaded': 'Modulo compilato su Drive',
  'template-imported': 'Modello aggiunto',
  'template-duplicated': 'Modello duplicato',
  'template-removed': 'Modello eliminato'
}

export const ACTIVITY_APP_STYLES: Readonly<
  Record<ActivityApp, { readonly icon: string; readonly label: string; readonly tone: string }>
> = {
  email: { icon: 'mail', label: 'Email', tone: 'bg-primary-container text-on-primary-container' },
  drive: {
    icon: 'add_to_drive',
    label: 'Drive',
    tone: 'bg-secondary-container text-on-secondary-container'
  },
  templates: {
    icon: 'assignment',
    label: 'Modelli',
    tone: 'bg-tertiary-container text-on-tertiary-container'
  }
}

const DAY_MS = 24 * 60 * 60 * 1000
const WEEK_DAYS = 7

const timeFormat = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' })
const dayFormat = new Intl.DateTimeFormat('it-IT', {
  weekday: 'long',
  day: 'numeric',
  month: 'long'
})

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

export function dayLabel(iso: string, now: Date): string {
  const days = Math.round((startOfDay(now) - startOfDay(new Date(iso))) / DAY_MS)
  if (days === 0) return 'Oggi'
  if (days === 1) return 'Ieri'
  const label = dayFormat.format(new Date(iso))
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function timeLabel(iso: string): string {
  return timeFormat.format(new Date(iso))
}

export type ActivityDay = {
  readonly label: string
  readonly entries: ReadonlyArray<ActivityEntry>
}

export function groupByDay(
  entries: ReadonlyArray<ActivityEntry>,
  now: Date
): ReadonlyArray<ActivityDay> {
  return entries.reduce<ReadonlyArray<ActivityDay>>((days, entry) => {
    const label = dayLabel(entry.at, now)
    const last = days.at(-1)
    return last?.label === label
      ? [...days.slice(0, -1), { label, entries: [...last.entries, entry] }]
      : [...days, { label, entries: [entry] }]
  }, [])
}

export function weekCounts(
  entries: ReadonlyArray<ActivityEntry>,
  now: Date
): Readonly<Record<ActivityApp, number>> {
  const since = startOfDay(now) - (WEEK_DAYS - 1) * DAY_MS
  return entries
    .filter((entry) => new Date(entry.at).getTime() >= since)
    .reduce((counts, entry) => ({ ...counts, [entry.app]: counts[entry.app] + 1 }), {
      email: 0,
      drive: 0,
      templates: 0
    })
}
