import type {
  DriveConnectResult,
  DriveCreateFolderResult,
  DriveDocumentResult,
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

type DocumentFailure = Extract<DriveDocumentResult, { ok: false }>['reason']

const DOCUMENT_MESSAGES: Readonly<Partial<Record<DocumentFailure, string>>> = {
  'access-denied': 'Non hai il permesso di aprire questo documento.',
  'not-found': 'Questo documento non è più su Drive.',
  unsupported: 'Si possono compilare moduli solo da documenti PDF o Word (.docx).',
  'too-large': 'Il documento è troppo grande da aprire qui.',
  unreadable: 'Non riesco a leggere questo documento.',
  invalid: 'Apri di nuovo la cartella e riprova.'
}

export function documentMessage(reason: DocumentFailure): string {
  return DOCUMENT_MESSAGES[reason] ?? GENERIC_ERROR_MESSAGE
}

const PREVIEW_MESSAGES: Readonly<Partial<Record<DocumentFailure, string>>> = {
  ...DOCUMENT_MESSAGES,
  unsupported:
    'Qui si vedono solo i documenti PDF e Word (.docx): per questo file premi Apri in Drive.'
}

export function previewMessage(reason: DocumentFailure): string {
  return PREVIEW_MESSAGES[reason] ?? GENERIC_ERROR_MESSAGE
}
