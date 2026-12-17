import { useState, type ReactNode } from 'react'

import { DriveConnectStep } from '@renderer/apps/drive/components/DriveConnectStep'
import { Icon } from '@renderer/components/ui/icon'
import type { DriveConnection } from '@renderer/apps/drive/hooks/use-drive-connection'
import { CONNECT_MESSAGES } from '@renderer/lib/drive-messages'
import { GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'

type DriveGateProps = {
  connection: DriveConnection
  authRequired: boolean
  onConnected: () => void
  children: ReactNode
}

function Centered({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      {children}
    </div>
  )
}

export function DriveGate({
  connection,
  authRequired,
  onConnected,
  children
}: DriveGateProps): React.JSX.Element {
  const [waiting, setWaiting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const status = connection.status
  const connected = status?.connected === true && !authRequired

  async function connect(): Promise<void> {
    setMessage(null)
    setWaiting(true)
    try {
      const result = await window.api.connectDrive()
      if (result.ok) {
        await connection.refresh()
        onConnected()
        return
      }
      if (result.reason !== 'cancelled') {
        setMessage(CONNECT_MESSAGES[result.reason])
      }
    } catch {
      setMessage(GENERIC_ERROR_MESSAGE)
    } finally {
      setWaiting(false)
    }
  }

  if (status === null) {
    return (
      <Centered>
        <span role="status" aria-label="Caricamento in corso" className="text-primary">
          <Icon name="progress_activity" size={36} className="animate-spin" />
        </span>
      </Centered>
    )
  }
  if (!status.configured) {
    return (
      <Centered>
        <Icon name="cloud_off" size={48} className="text-on-surface-variant" />
        <p data-testid="drive-not-configured" className="max-w-[420px] text-[15px]">
          Google Drive non è disponibile in questa versione dell&apos;app. Puoi comunque salvare le
          email sul computer dal menu ⋮ di ogni email.
        </p>
      </Centered>
    )
  }
  if (!connected) {
    return (
      <Centered>
        <DriveConnectStep
          waiting={waiting}
          message={message}
          reconnecting={authRequired}
          onConnect={() => void connect()}
        />
      </Centered>
    )
  }
  return <>{children}</>
}
