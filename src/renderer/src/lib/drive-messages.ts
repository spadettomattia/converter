import type {
  DriveConnectResult,
  DriveCreateFolderResult,
  DriveUploadFailureReason
} from '@shared/ipc'

import { DOC_UNAVAILABLE_MESSAGE, GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'

type ConnectFailure = Exclude<Extract<DriveConnectResult, { ok: false }>['reason'], 'cancelled'>

export const CONNECT_MESSAGES: Readonly<Record<ConnectFailure, string>> = {
  'not-configured': "Google Drive non è configurato in questa versione dell'app.",
  'access-denied': "Non è stato concesso l'accesso. Riprova e premi Consenti.",
  failed: GENERIC_ERROR_MESSAGE
}

export const UPLOAD_MESSAGES: Readonly<Partial<Record<DriveUploadFailureReason, string>>> = {
  'access-denied': 'Non hai il permesso di salvare in questa cartella.',
  'folder-unavailable': 'Questa cartella non è più disponibile. Scegline un’altra.',
  'doc-unavailable': DOC_UNAVAILABLE_MESSAGE
}

export function uploadMessage(reason: DriveUploadFailureReason): string {
  return UPLOAD_MESSAGES[reason] ?? GENERIC_ERROR_MESSAGE
}

type CreateFolderFailureReason = Extract<DriveCreateFolderResult, { ok: false }>['reason']

const CREATE_FOLDER_MESSAGES: Readonly<Partial<Record<CreateFolderFailureReason, string>>> = {
  invalid: 'Scrivi un nome valido per la cartella.',
  'access-denied': 'Non hai il permesso di creare cartelle qui.',
  'folder-unavailable': 'Questa cartella non è più disponibile. Scegline un’altra.'
}

export function createFolderMessage(reason: CreateFolderFailureReason): string {
  return CREATE_FOLDER_MESSAGES[reason] ?? GENERIC_ERROR_MESSAGE
}

type ContactsConnectFailure = Exclude<
  Extract<DriveConnectResult, { ok: false }>['reason'],
  'cancelled'
>

const CONTACTS_CONNECT_MESSAGES: Readonly<Partial<Record<ContactsConnectFailure, string>>> = {
  'access-denied': 'Non hai concesso l’accesso ai contatti: i suggerimenti restano quelli di prima.'
}

export function contactsConnectMessage(reason: ContactsConnectFailure): string {
  return CONTACTS_CONNECT_MESSAGES[reason] ?? GENERIC_ERROR_MESSAGE
}
