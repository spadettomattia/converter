import type { IncomingMessage, RequestListener, Server, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { timingSafeEqual } from 'node:crypto'

import { DRIVE_FILE_ID_PATTERN, GOOGLE_AUTH_URL_PREFIX } from './config'
import { ERROR_PAGE, PAGE_HEADERS, REJECTED_PAGE, SUCCESS_PAGE } from './loopback-pages'

const LOOPBACK_HOST = '127.0.0.1'
const CALLBACK_PATH = '/'
const ACCESS_DENIED = 'access_denied'
const HTTP_OK = 200
const HTTP_BAD_REQUEST = 400

export class AuthCancelledError extends Error {
  constructor(message = 'Authorization cancelled') {
    super(message)
    this.name = 'AuthCancelledError'
  }
}

export class AuthDeniedError extends Error {
  constructor(message = 'Authorization denied') {
    super(message)
    this.name = 'AuthDeniedError'
  }
}

export class AuthFailedError extends Error {
  constructor(message = 'Authorization failed') {
    super(message)
    this.name = 'AuthFailedError'
  }
}

export type AuthorizationResult = {
  readonly code: string
  readonly codeVerifier: string
  readonly redirectUri: string
  readonly pickedFileId: string | null
}

export type LoopbackSession = {
  readonly result: Promise<AuthorizationResult>
  readonly cancel: () => void
}

export type LoopbackDeps = {
  readonly createServer: (listener: RequestListener) => Server
  readonly openExternal: (url: string) => Promise<void>
  readonly buildAuthUrl: (params: {
    readonly redirectUri: string
    readonly state: string
    readonly codeChallenge: string
    readonly pickFolder: boolean
  }) => string
  readonly generatePkce: () => Promise<{
    readonly codeVerifier: string
    readonly codeChallenge: string
  }>
  readonly generateState: () => string
  readonly timeoutMs: number
  readonly expectPick: boolean
}

type Verdict =
  | { readonly kind: 'ignore' }
  | { readonly kind: 'code'; readonly code: string; readonly pickedFileId: string | null }
  | { readonly kind: 'fail'; readonly error: Error }

function pickedFileIdFrom(url: URL): string | Error {
  const first = url.searchParams.get('picked_file_ids')?.split(',')[0] ?? ''
  if (first === '') {
    return new AuthCancelledError('No folder picked')
  }
  return DRIVE_FILE_ID_PATTERN.test(first) ? first : new AuthFailedError('Malformed picked id')
}

function isSameState(received: string | null, expected: string): boolean {
  if (received === null) {
    return false
  }
  const receivedBytes = Buffer.from(received)
  const expectedBytes = Buffer.from(expected)
  return (
    receivedBytes.length === expectedBytes.length && timingSafeEqual(receivedBytes, expectedBytes)
  )
}

function judgeRequest(request: IncomingMessage, state: string, expectPick: boolean): Verdict {
  const url = new URL(request.url ?? '', `http://${LOOPBACK_HOST}`)
  if (request.method !== 'GET' || url.pathname !== CALLBACK_PATH) {
    return { kind: 'ignore' }
  }
  if (!isSameState(url.searchParams.get('state'), state)) {
    return { kind: 'ignore' }
  }
  const denial = url.searchParams.get('error')
  if (denial !== null && expectPick) {
    return { kind: 'fail', error: new AuthCancelledError('Folder picking cancelled') }
  }
  if (denial !== null) {
    return {
      kind: 'fail',
      error: denial === ACCESS_DENIED ? new AuthDeniedError() : new AuthFailedError(denial)
    }
  }
  const code = url.searchParams.get('code')
  if (!code) {
    return { kind: 'fail', error: new AuthFailedError('Missing authorization code') }
  }
  if (!expectPick) {
    return { kind: 'code', code, pickedFileId: null }
  }
  const picked = pickedFileIdFrom(url)
  return picked instanceof Error
    ? { kind: 'fail', error: picked }
    : { kind: 'code', code, pickedFileId: picked }
}

function reply(response: ServerResponse, status: number, page: string, onSent: () => void): void {
  response.writeHead(status, PAGE_HEADERS)
  response.end(page, onSent)
}

function listen(server: Server): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, LOOPBACK_HOST, () => resolve((server.address() as AddressInfo).port))
  })
}

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve) => {
    if (!server.listening) {
      resolve()
      return
    }
    server.close(() => resolve())
    server.closeAllConnections()
  })
}

type Completion = {
  readonly result: Promise<AuthorizationResult>
  readonly isFinished: () => boolean
  readonly finish: (outcome: AuthorizationResult | Error) => Promise<void>
}

function createCompletion(server: Server, timeoutMs: number): Completion {
  let settle: (outcome: AuthorizationResult | Error) => void = () => undefined
  const result = new Promise<AuthorizationResult>((resolve, reject) => {
    settle = (outcome) => (outcome instanceof Error ? reject(outcome) : resolve(outcome))
  })
  let finished = false
  const finish = async (outcome: AuthorizationResult | Error): Promise<void> => {
    if (finished) {
      return
    }
    finished = true
    clearTimeout(timer)
    await closeServer(server)
    settle(outcome)
  }
  const timer = setTimeout(
    () => void finish(new AuthCancelledError('Authorization timed out')),
    timeoutMs
  )
  return { result, isFinished: () => finished, finish }
}

async function openInBrowser(deps: LoopbackDeps, url: string): Promise<void> {
  if (!url.startsWith(GOOGLE_AUTH_URL_PREFIX)) {
    throw new AuthFailedError('Unexpected authorization URL')
  }
  await deps.openExternal(url)
}

export async function startLoopbackAuthorization(deps: LoopbackDeps): Promise<LoopbackSession> {
  const { codeVerifier, codeChallenge } = await deps.generatePkce()
  const state = deps.generateState()
  let redirectUri = ''

  const server = deps.createServer((request, response) => {
    const verdict = judgeRequest(request, state, deps.expectPick)
    if (completion.isFinished() || verdict.kind === 'ignore') {
      reply(response, HTTP_BAD_REQUEST, REJECTED_PAGE, () => undefined)
      return
    }
    const { finish } = completion
    if (verdict.kind === 'code') {
      const { code, pickedFileId } = verdict
      reply(
        response,
        HTTP_OK,
        SUCCESS_PAGE,
        () => void finish({ code, codeVerifier, redirectUri, pickedFileId })
      )
      return
    }
    reply(response, HTTP_BAD_REQUEST, ERROR_PAGE, () => void finish(verdict.error))
  })

  redirectUri = `http://${LOOPBACK_HOST}:${await listen(server)}`
  const completion = createCompletion(server, deps.timeoutMs)

  try {
    await openInBrowser(
      deps,
      deps.buildAuthUrl({ redirectUri, state, codeChallenge, pickFolder: deps.expectPick })
    )
  } catch (error) {
    await completion.finish(new AuthFailedError('Authorization could not start'))
    completion.result.catch(() => undefined)
    throw error
  }
  return {
    result: completion.result,
    cancel: () => void completion.finish(new AuthCancelledError())
  }
}
