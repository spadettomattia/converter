import { createServer, get, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { describe, expect, it, vi } from 'vitest'

import {
  AuthCancelledError,
  AuthDeniedError,
  AuthFailedError,
  startLoopbackAuthorization,
  type LoopbackDeps,
  type LoopbackSession
} from './oauth-loopback'

type Reply = {
  readonly status: number
  readonly body: string
  readonly headers: Readonly<Record<string, string | string[] | undefined>>
}

function request(url: string, method = 'GET'): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const outgoing = get(url, { method }, (response) => {
      let body = ''
      response.setEncoding('utf8')
      response.on('data', (chunk: string) => (body += chunk))
      response.on('end', () =>
        resolve({ status: response.statusCode ?? 0, body, headers: response.headers })
      )
    })
    outgoing.on('error', reject)
    outgoing.end()
  })
}

type Harness = {
  readonly session: LoopbackSession
  readonly redirectUri: string
  readonly state: string
  readonly server: Server
  readonly openExternal: ReturnType<typeof vi.fn>
}

async function start(overrides: Partial<LoopbackDeps> = {}): Promise<Harness> {
  let server: Server | undefined
  const openExternal = vi.fn<(url: string) => Promise<void>>(async () => undefined)
  const session = await startLoopbackAuthorization({
    createServer: (listener) => {
      server = createServer(listener)
      return server
    },
    openExternal,
    buildAuthUrl: ({ redirectUri, state, codeChallenge }) =>
      `https://accounts.google.com/o/oauth2/v2/auth?redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}&code_challenge=${codeChallenge}`,
    generatePkce: async () => ({ codeVerifier: 'verifier-1', codeChallenge: 'challenge-1' }),
    generateState: () => 'state-1',
    expectPick: false,
    timeoutMs: 5_000,
    ...overrides
  })
  const authUrl = new URL(openExternal.mock.calls[0][0] as string)
  return {
    session,
    redirectUri: authUrl.searchParams.get('redirect_uri') as string,
    state: authUrl.searchParams.get('state') as string,
    server: server as Server,
    openExternal
  }
}

describe('startLoopbackAuthorization', () => {
  it('listens on the loopback interface and opens the Google URL', async () => {
    const { server, redirectUri, session, state } = await start()

    const address = server.address() as AddressInfo
    expect(address.address).toBe('127.0.0.1')
    expect(redirectUri).toBe(`http://127.0.0.1:${address.port}`)
    session.cancel()
    await expect(session.result).rejects.toBeInstanceOf(AuthCancelledError)
    expect(state).toBe('state-1')
  })

  it('refuses to open a URL that is not on accounts.google.com', async () => {
    let server: Server | undefined
    await expect(
      start({
        createServer: (listener) => {
          server = createServer(listener)
          return server
        },
        buildAuthUrl: () => 'https://evil.test/o/oauth2/v2/auth'
      })
    ).rejects.toBeInstanceOf(AuthFailedError)
    expect(server?.listening).toBe(false)
  })

  it('resolves with the code, the verifier and the redirect URI, then closes the server', async () => {
    const { server, session, redirectUri } = await start()

    const reply = await request(`${redirectUri}/?state=state-1&code=the-code`)

    expect(reply.status).toBe(200)
    expect(reply.body).toContain('Accesso completato. Puoi tornare a EML Converter.')
    expect(reply.headers['content-security-policy']).toBe("default-src 'none'")
    await expect(session.result).resolves.toEqual({
      code: 'the-code',
      codeVerifier: 'verifier-1',
      redirectUri,
      pickedFileId: null
    })
    expect(server.listening).toBe(false)
  })

  it('answers 400 to a callback with the wrong state and keeps waiting for the real one', async () => {
    const { server, session, redirectUri } = await start()

    const forged = await request(`${redirectUri}/?state=forged&code=the-code`)
    const shorter = await request(`${redirectUri}/?state=s&code=the-code`)
    const missing = await request(`${redirectUri}/?code=the-code`)

    expect(forged.status).toBe(400)
    expect(shorter.status).toBe(400)
    expect(missing.status).toBe(400)
    expect(server.listening).toBe(true)
    const reply = await request(`${redirectUri}/?state=state-1&code=real`)
    expect(reply.status).toBe(200)
    await expect(session.result).resolves.toMatchObject({ code: 'real' })
  })

  it('answers 400 to an unrelated path and keeps waiting', async () => {
    const { server, session, redirectUri } = await start()

    const favicon = await request(`${redirectUri}/favicon.ico?state=state-1&code=x`)
    const post = await request(`${redirectUri}/?state=state-1&code=x`, 'POST')

    expect(favicon.status).toBe(400)
    expect(post.status).toBe(400)
    expect(server.listening).toBe(true)
    const reply = await request(`${redirectUri}/?state=state-1&code=real`)
    expect(reply.status).toBe(200)
    await expect(session.result).resolves.toMatchObject({ code: 'real' })
  })

  it('treats a denied consent as an access denial, not a cancellation', async () => {
    const { session, redirectUri } = await start()
    const settled = session.result.catch((error: unknown) => error)

    const reply = await request(`${redirectUri}/?state=state-1&error=access_denied`)

    expect(reply.status).toBe(400)
    expect(await settled).toBeInstanceOf(AuthDeniedError)
    expect(await settled).not.toBeInstanceOf(AuthCancelledError)
  })

  it('fails when the callback carries no code', async () => {
    const { session, redirectUri } = await start()
    const settled = session.result.catch((error: unknown) => error)

    await request(`${redirectUri}/?state=state-1`)

    expect(await settled).toBeInstanceOf(AuthFailedError)
  })

  it('rejects with a cancellation when the user cancels', async () => {
    const { server, session } = await start()

    session.cancel()

    await expect(session.result).rejects.toBeInstanceOf(AuthCancelledError)
    expect(server.listening).toBe(false)
  })

  it('rejects with a cancellation after the timeout', async () => {
    vi.useFakeTimers()
    try {
      const { server, session } = await start({ timeoutMs: 1_000 })
      const settled = session.result.catch((error: unknown) => error)

      await vi.advanceTimersByTimeAsync(1_001)

      expect(await settled).toBeInstanceOf(AuthCancelledError)
      expect(server.listening).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('closes the server and fails when the browser cannot be opened', async () => {
    let server: Server | undefined
    await expect(
      start({
        createServer: (listener) => {
          server = createServer(listener)
          return server
        },
        openExternal: vi.fn(async () => {
          throw new Error('no browser')
        })
      })
    ).rejects.toThrow('no browser')
    expect(server?.listening).toBe(false)
  })

  describe('folder picking round', () => {
    it('returns the first picked folder id', async () => {
      const { session, redirectUri } = await start({ expectPick: true })

      await request(
        `${redirectUri}/?state=state-1&code=c&picked_file_ids=1AbC_dEf-123456,Other_id-9999999`
      )

      await expect(session.result).resolves.toMatchObject({
        code: 'c',
        pickedFileId: '1AbC_dEf-123456'
      })
    })

    it('rejects a malformed picked id', async () => {
      const { session, redirectUri } = await start({ expectPick: true })
      const settled = session.result.catch((error: unknown) => error)

      await request(`${redirectUri}/?state=state-1&code=c&picked_file_ids=../../x`)

      expect(await settled).toBeInstanceOf(AuthFailedError)
    })

    it('treats a callback without a picked folder as a cancellation', async () => {
      const { session, redirectUri } = await start({ expectPick: true })
      const settled = session.result.catch((error: unknown) => error)

      await request(`${redirectUri}/?state=state-1&code=c`)

      expect(await settled).toBeInstanceOf(AuthCancelledError)
    })

    it('treats the picker error as a cancellation', async () => {
      const { session, redirectUri } = await start({ expectPick: true })
      const settled = session.result.catch((error: unknown) => error)

      await request(`${redirectUri}/?state=state-1&error=access_denied`)

      expect(await settled).toBeInstanceOf(AuthCancelledError)
    })

    it('ignores picked ids on a plain login round', async () => {
      const { session, redirectUri } = await start()

      await request(`${redirectUri}/?state=state-1&code=c&picked_file_ids=1AbC_dEf-123456`)

      await expect(session.result).resolves.toMatchObject({ pickedFileId: null })
    })
  })
})
