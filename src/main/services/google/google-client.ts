import { drive } from '@googleapis/drive'
import { OAuth2Client } from 'google-auth-library'

import type { GoogleConfig } from './config'
import type { GoogleAccount, GoogleClientPort } from './drive-service'
import { parseGrantedScopes } from './granted-scopes'
import { PEOPLE_PAGE_SIZE, type PeopleApi } from './people-service'
import type { DrivePermissionsApi } from './drive-sharing'
import type { DriveFilesApi } from './drive-upload'

const PEOPLE_API_URL = 'https://people.googleapis.com/v1/'

function createOAuthClient(config: GoogleConfig): OAuth2Client {
  return new OAuth2Client({ clientId: config.clientId, clientSecret: config.clientSecret })
}

function authorizedClient(config: GoogleConfig, refreshToken: string): OAuth2Client {
  const auth = createOAuthClient(config)
  auth.setCredentials({ refresh_token: refreshToken })
  return auth
}

function createPermissionsApi(auth: OAuth2Client): DrivePermissionsApi {
  const { permissions } = drive({ version: 'v3', auth })
  return {
    list: (params) => permissions.list(params),
    create: (params) => permissions.create({ ...params, requestBody: { ...params.requestBody } }),
    update: (params) => permissions.update({ ...params, requestBody: { ...params.requestBody } }),
    delete: (params) => permissions.delete(params)
  }
}

async function readAccount(auth: OAuth2Client): Promise<GoogleAccount | null> {
  const { data } = await drive({ version: 'v3', auth }).about.get({
    fields: 'user(permissionId,emailAddress)'
  })
  const id = data.user?.permissionId
  return id ? { id, email: data.user?.emailAddress ?? null } : null
}

function createPeopleApi(auth: OAuth2Client): PeopleApi {
  const read = async (path: string, params: Record<string, string>): Promise<unknown> =>
    (await auth.request<unknown>({ url: `${PEOPLE_API_URL}${path}`, params })).data
  const withPage = (pageToken: string | null): Record<string, string> =>
    pageToken === null ? {} : { pageToken }
  return {
    connections: (pageToken) =>
      read('people/me/connections', {
        personFields: 'names,emailAddresses',
        pageSize: String(PEOPLE_PAGE_SIZE),
        ...withPage(pageToken)
      }),
    otherContacts: (pageToken) =>
      read('otherContacts', {
        readMask: 'names,emailAddresses',
        pageSize: String(PEOPLE_PAGE_SIZE),
        ...withPage(pageToken)
      })
  }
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
      }),
    update: (params) => files.update({ ...params, requestBody: { ...params.requestBody } })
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
      return tokens.refresh_token
        ? { refreshToken: tokens.refresh_token, scopes: parseGrantedScopes(tokens.scope) }
        : null
    },
    account(refreshToken) {
      return readAccount(authorizedClient(config, refreshToken))
    },
    people(refreshToken) {
      return createPeopleApi(authorizedClient(config, refreshToken))
    },
    files(refreshToken) {
      return createFilesApi(authorizedClient(config, refreshToken))
    },
    permissions(refreshToken) {
      return createPermissionsApi(authorizedClient(config, refreshToken))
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
