import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library'

import { DRIVE_FOLDER_MIME_TYPE, GOOGLE_DRIVE_SCOPE, type GoogleConfig } from './config'

export type AuthUrlParams = {
  readonly redirectUri: string
  readonly state: string
  readonly codeChallenge: string
  readonly pickFolder?: boolean
}

function withFolderPicker(authUrl: string): string {
  const url = new URL(authUrl)
  url.searchParams.set('trigger_onepick', 'true')
  url.searchParams.set('allow_folder_selection', 'true')
  url.searchParams.set('mimetypes', DRIVE_FOLDER_MIME_TYPE)
  return url.toString()
}

export function buildAuthUrl(config: GoogleConfig, params: AuthUrlParams): string {
  const client = new OAuth2Client({
    clientId: config.clientId,
    clientSecret: config.clientSecret
  })
  const url = client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: [GOOGLE_DRIVE_SCOPE],
    redirect_uri: params.redirectUri,
    state: params.state,
    code_challenge: params.codeChallenge,
    code_challenge_method: CodeChallengeMethod.S256
  })
  return params.pickFolder ? withFolderPicker(url) : url
}
