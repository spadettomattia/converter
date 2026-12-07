import { contextBridge, ipcRenderer } from 'electron'

import type { RendererApi } from '@shared/api'
import { IPC_CHANNELS } from '@shared/ipc'
import { parseUpdateReadyInfo } from '@shared/update'

const api: RendererApi = {
  parseEmlFiles: (files) => ipcRenderer.invoke(IPC_CHANNELS.parseEml, files),
  openEmlDialog: () => ipcRenderer.invoke(IPC_CHANNELS.openEmlDialog),
  listEmlFolder: () => ipcRenderer.invoke(IPC_CHANNELS.listEmlFolder),
  chooseEmlFolder: () => ipcRenderer.invoke(IPC_CHANNELS.chooseEmlFolder),
  useDownloadsFolder: () => ipcRenderer.invoke(IPC_CHANNELS.useDownloadsFolder),
  openListedEml: (entryId) => ipcRenderer.invoke(IPC_CHANNELS.openListedEml, { entryId }),
  removeEmail: (emailId) => ipcRenderer.invoke(IPC_CHANNELS.removeEmail, { emailId }),
  exportDocument: (request) => ipcRenderer.invoke(IPC_CHANNELS.exportDocument, request),
  createEmailDraft: (request) => ipcRenderer.invoke(IPC_CHANNELS.emailDraft, request),
  getDriveStatus: () => ipcRenderer.invoke(IPC_CHANNELS.driveStatus),
  uploadToDrive: (request) => ipcRenderer.invoke(IPC_CHANNELS.driveUpload, request),
  connectDrive: () => ipcRenderer.invoke(IPC_CHANNELS.driveConnect),
  listDriveFolders: (request) => ipcRenderer.invoke(IPC_CHANNELS.driveListFolders, request),
  createDriveFolder: (request) => ipcRenderer.invoke(IPC_CHANNELS.driveCreateFolder, request),
  pickDriveFolder: () => ipcRenderer.invoke(IPC_CHANNELS.drivePickFolder),
  cancelDriveAuth: () => ipcRenderer.invoke(IPC_CHANNELS.driveCancelAuth),
  disconnectDrive: () => ipcRenderer.invoke(IPC_CHANNELS.driveDisconnect),
  openDriveFile: (request) => ipcRenderer.invoke(IPC_CHANNELS.driveOpenFile, request),
  uploadAttachmentsToDrive: (request) =>
    ipcRenderer.invoke(IPC_CHANNELS.driveUploadAttachments, request),
  getDriveSharing: (request) => ipcRenderer.invoke(IPC_CHANNELS.driveSharing, request),
  changeDriveSharing: (change) => ipcRenderer.invoke(IPC_CHANNELS.driveChangeSharing, change),
  trashDriveItem: (request) => ipcRenderer.invoke(IPC_CHANNELS.driveTrash, request),
  getDriveHistory: () => ipcRenderer.invoke(IPC_CHANNELS.driveHistory),
  getDriveCloudStatus: (request) => ipcRenderer.invoke(IPC_CHANNELS.driveCloudStatus, request),
  openAttachment: (request) => ipcRenderer.invoke(IPC_CHANNELS.openAttachment, request),
  getUpdateState: () => ipcRenderer.invoke(IPC_CHANNELS.updateState),
  installUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.updateInstall),
  onUpdateReady: (listener) => {
    const handler = (_event: unknown, payload: unknown): void => {
      const info = parseUpdateReadyInfo(payload)
      if (info) {
        listener(info)
      }
    }
    ipcRenderer.on(IPC_CHANNELS.updateReady, handler)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.updateReady, handler)
    }
  }
}

contextBridge.exposeInMainWorld('api', api)
