import type { ActivityInput } from '../../../shared/activity'
import { runBestEffort } from '../../best-effort'
import type { ActivityLogStore } from './activity-log-store'

export type RecordActivity = (input: ActivityInput) => Promise<void>

export type ActivityRecorderDeps = {
  readonly store: Pick<ActivityLogStore, 'record'>
  readonly timeoutMs: number
  readonly logError: (error: unknown) => void
}

export function createActivityRecorder({
  store,
  timeoutMs,
  logError
}: ActivityRecorderDeps): RecordActivity {
  return (input) =>
    runBestEffort(
      () =>
        store.record(input).catch((error: unknown) => {
          logError(error)
        }),
      timeoutMs
    )
}
