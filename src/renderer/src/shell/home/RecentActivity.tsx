import { Icon } from '@renderer/components/ui/icon'
import { cn } from '@renderer/lib/utils'
import type { ActivityApp, ActivityEntry } from '@shared/activity'

import {
  ACTIVITY_APP_STYLES,
  ACTIVITY_KIND_LABELS,
  groupByDay,
  timeLabel,
  weekCounts
} from './activity-format'

type RecentActivityProps = {
  entries: ReadonlyArray<ActivityEntry> | null
  failed: boolean
  now: Date
  onOpen: (app: ActivityApp) => void
}

function entryDetail(entry: ActivityEntry): string {
  const parts = [
    ACTIVITY_KIND_LABELS[entry.kind],
    entry.count && entry.count > 1 ? `${entry.count} elementi` : null,
    entry.place ? `in ${entry.place}` : null
  ]
  return parts.filter(Boolean).join(' · ')
}

function ActivityRow({
  entry,
  onOpen
}: {
  entry: ActivityEntry
  onOpen: (app: ActivityApp) => void
}): React.JSX.Element {
  const style = ACTIVITY_APP_STYLES[entry.app]
  return (
    <li>
      <button
        type="button"
        data-testid="activity-row"
        onClick={() => onOpen(entry.app)}
        className="flex w-full items-center gap-4 rounded-2xl px-4 py-3 text-left transition-colors hover:bg-on-surface/8 focus-visible:bg-on-surface/12 focus-visible:outline-none"
      >
        <span
          className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', style.tone)}
        >
          <Icon name={style.icon} size={24} filled />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-medium">{entry.title}</span>
          <span className="block truncate text-sm text-on-surface-variant">
            {entryDetail(entry)}
          </span>
        </span>
        <span className="shrink-0 text-sm text-on-surface-variant">{timeLabel(entry.at)}</span>
      </button>
    </li>
  )
}

function WeekSummary({
  entries,
  now
}: {
  entries: ReadonlyArray<ActivityEntry>
  now: Date
}): React.JSX.Element {
  const counts = weekCounts(entries, now)
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Ultimi 7 giorni">
      {(Object.keys(ACTIVITY_APP_STYLES) as ReadonlyArray<ActivityApp>).map((app) => (
        <li
          key={app}
          data-testid={`activity-count-${app}`}
          className={cn(
            'flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium',
            ACTIVITY_APP_STYLES[app].tone
          )}
        >
          <Icon name={ACTIVITY_APP_STYLES[app].icon} size={18} filled />
          {ACTIVITY_APP_STYLES[app].label}: {counts[app]}
        </li>
      ))}
    </ul>
  )
}

export function RecentActivity({
  entries,
  failed,
  now,
  onOpen
}: RecentActivityProps): React.JSX.Element {
  return (
    <section
      aria-labelledby="recent-activity-title"
      data-testid="recent-activity"
      className="flex w-full max-w-[1180px] flex-col gap-4 rounded-[28px] bg-surface-container-low p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="recent-activity-title" className="text-[22px] font-semibold">
            Attività recenti
          </h2>
          <p className="text-[15px] text-on-surface-variant">
            Cosa hai fatto negli ultimi giorni, strumento per strumento.
          </p>
        </div>
        {entries && entries.length > 0 && <WeekSummary entries={entries} now={now} />}
      </div>
      {entries === null && (
        <p className="text-[15px] text-on-surface-variant">Carico le attività…</p>
      )}
      {failed && (
        <p className="text-[15px] text-error">Non riesco a leggere le attività recenti.</p>
      )}
      {entries?.length === 0 && !failed && (
        <p data-testid="activity-empty" className="text-[15px] text-on-surface-variant">
          Ancora niente: quando metti un&apos;email su Drive, crei una cartella o compili un modulo,
          lo trovi qui.
        </p>
      )}
      {groupByDay(entries ?? [], now).map((day) => (
        <div key={day.label} className="flex flex-col gap-1">
          <h3 className="px-4 text-sm font-medium text-on-surface-variant">{day.label}</h3>
          <ul className="flex flex-col">
            {day.entries.map((entry) => (
              <ActivityRow key={entry.id} entry={entry} onOpen={onOpen} />
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}
