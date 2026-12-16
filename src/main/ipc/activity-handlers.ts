import { ipcMain } from 'electron'

import type { ActivityListResult } from '../../shared/activity'
import { IPC_CHANNELS } from '../../shared/ipc'
import type { ActivityLogStore } from '../services/activity/activity-log-store'
import { activityListRequestSchema } from './schemas'
import { createTrustedSenderCheck, type TrustedSenderConfig } from './trusted-sender'

export type ActivityHandlersConfig = TrustedSenderConfig & {
  readonly store: ActivityLogStore
}

const LIST_REJECTED: ActivityListResult = { ok: false, reason: 'invalid' }

export async function handleActivityList(
  store: ActivityLogStore,
  payload: unknown
): Promise<ActivityListResult> {
  const request = activityListRequestSchema.safeParse(payload)
  return request.success ? { ok: true, entries: await store.list(request.data) } : LIST_REJECTED
}

export function registerActivityHandlers(config: ActivityHandlersConfig): void {
  const { store } = config
  const isTrusted = createTrustedSenderCheck(config)

  ipcMain.handle(IPC_CHANNELS.activityList, (event, payload: unknown) =>
    isTrusted(event) ? handleActivityList(store, payload) : LIST_REJECTED
  )
  ipcMain.handle(IPC_CHANNELS.activityClear, async (event) => {
    if (isTrusted(event)) {
      await store.clear()
    }
  })
}
