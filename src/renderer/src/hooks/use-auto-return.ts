import { useCallback, useEffect, useRef, useState } from 'react'

export const AUTO_RETURN_SECONDS = 60
const TICK_MS = 1000

export type AutoReturn = {
  readonly secondsLeft: number
  readonly stopped: boolean
  readonly stop: () => void
}

export function useAutoReturn(onElapsed: () => void, paused: boolean): AutoReturn {
  const [secondsLeft, setSecondsLeft] = useState(AUTO_RETURN_SECONDS)
  const [stopped, setStopped] = useState(false)
  const callback = useRef(onElapsed)

  useEffect(() => {
    callback.current = onElapsed
  }, [onElapsed])

  const running = !paused && !stopped
  const [wasRunning, setWasRunning] = useState(running)
  if (running !== wasRunning) {
    setWasRunning(running)
    if (running) {
      setSecondsLeft(AUTO_RETURN_SECONDS)
    }
  }
  useEffect(() => {
    if (!running) {
      return
    }
    const id = setInterval(() => setSecondsLeft((left) => Math.max(left - 1, 0)), TICK_MS)
    return () => clearInterval(id)
  }, [running])

  useEffect(() => {
    if (running && secondsLeft === 0) {
      callback.current()
    }
  }, [running, secondsLeft])

  const stop = useCallback(() => setStopped(true), [])
  return { secondsLeft, stopped, stop }
}
