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

const SUBFRAME_ALLOWED_URLS: ReadonlySet<string> = new Set(['about:srcdoc', 'about:blank'])

export type FrameNavigation = {
  readonly url: string
  readonly isMainFrame: boolean
}

export function isAllowedFrameNavigation(
  { url, isMainFrame }: FrameNavigation,
  rendererDevUrl: string | undefined,
  rendererFilePath: string
): boolean {
  if (!isMainFrame) {
    return SUBFRAME_ALLOWED_URLS.has(url)
  }
  try {
    return isAllowedNavigation(url, rendererDevUrl, rendererFilePath)
  } catch {
    return false
  }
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
