export async function runBestEffort(task: () => Promise<void>, timeoutMs: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs)
  })
  try {
    await Promise.race([task().catch(() => undefined), timeout])
  } finally {
    clearTimeout(timer)
  }
}
