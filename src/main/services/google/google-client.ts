import { drive } from '@googleapis/drive'
import { OAuth2Client } from 'google-auth-library'

import type { GoogleConfig } from './config'
import type { GoogleClientPort } from './drive-service'
import type { DriveFilesApi } from './drive-upload'

function createOAuthClient(config: GoogleConfig): OAuth2Client {
  return new OAuth2Client({ clientId: config.clientId, clientSecret: config.clientSecret })
}

function createFilesApi(auth: OAuth2Client): DriveFilesApi {
  const { files } = drive({ version: 'v3', auth })
  return {
    get: (params) => files.get(params),
    list: (params) => files.list(params),
    create: (params) =>
      files.create({
        requestBody: { ...params.requestBody, parents: params.requestBody.parents?.slice() },
        media: params.media,
        fields: params.fields,
        supportsAllDrives: params.supportsAllDrives
      })
  }
}

export function createGoogleClient(config: GoogleConfig): GoogleClientPort {
  return {
    async exchangeCode({ code, codeVerifier, redirectUri }) {
      const { tokens } = await createOAuthClient(config).getToken({
        code,
        codeVerifier,
        redirect_uri: redirectUri
      })
      return tokens.refresh_token ?? null
    },
    files(refreshToken) {
      const auth = createOAuthClient(config)
      auth.setCredentials({ refresh_token: refreshToken })
      return createFilesApi(auth)
    },
    async revoke(refreshToken) {
      await createOAuthClient(config).revokeToken(refreshToken)
    }
  }
}

export function createPkceGenerator(
  config: GoogleConfig
): () => Promise<{ readonly codeVerifier: string; readonly codeChallenge: string }> {
  return async () => {
    const { codeVerifier, codeChallenge } =
      await createOAuthClient(config).generateCodeVerifierAsync()
    if (!codeChallenge) {
      throw new Error('PKCE code challenge was not generated')
    }
    return { codeVerifier, codeChallenge }
  }
}
