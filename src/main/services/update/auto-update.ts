export type UpdateChecker = {
  readonly checkForUpdatesAndNotify: () => Promise<unknown>
}

export type AutoUpdateDeps = {
  readonly isPackaged: boolean
  readonly updater: UpdateChecker
  readonly logError: (error: unknown) => void
}

export async function checkForUpdates({
  isPackaged,
  updater,
  logError
}: AutoUpdateDeps): Promise<void> {
  if (!isPackaged) return
  try {
    await updater.checkForUpdatesAndNotify()
  } catch (error) {
    logError(error)
  }
}
