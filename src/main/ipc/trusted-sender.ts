import type { IpcMainInvokeEvent } from 'electron'

import { isTrustedSender } from '../navigation'

export type TrustedSenderConfig = {
  readonly rendererDevUrl: string | undefined
  readonly rendererFilePath: string
}

export function createTrustedSenderCheck({
  rendererDevUrl,
  rendererFilePath
}: TrustedSenderConfig): (event: IpcMainInvokeEvent) => boolean {
  return (event) =>
    event.senderFrame !== null &&
    event.senderFrame === event.sender.mainFrame &&
    isTrustedSender(event.senderFrame.url, rendererDevUrl, rendererFilePath)
}
