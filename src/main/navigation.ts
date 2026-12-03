import { pathToFileURL } from 'node:url'

export function isAllowedNavigation(
  targetUrl: string,
  rendererDevUrl: string | undefined,
  rendererFilePath: string
): boolean {
  if (rendererDevUrl) {
    return new URL(targetUrl).origin === new URL(rendererDevUrl).origin
  }

  return targetUrl === pathToFileURL(rendererFilePath).href
}

export function isTrustedSender(
  senderUrl: string | undefined,
  rendererDevUrl: string | undefined,
  rendererFilePath: string
): boolean {
  if (!senderUrl) {
    return false
  }
  try {
    return isAllowedNavigation(senderUrl, rendererDevUrl, rendererFilePath)
  } catch {
    return false
  }
}
