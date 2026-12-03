import { contextBridge, ipcRenderer } from 'electron'

import type { RendererApi } from '@shared/api'
import { IPC_CHANNELS } from '@shared/ipc'

const api: RendererApi = {
  parseEmlFiles: (files) => ipcRenderer.invoke(IPC_CHANNELS.parseEml, files),
  openEmlDialog: () => ipcRenderer.invoke(IPC_CHANNELS.openEmlDialog),
  removeEmail: (emailId) => ipcRenderer.invoke(IPC_CHANNELS.removeEmail, { emailId }),
  exportDocument: (request) => ipcRenderer.invoke(IPC_CHANNELS.exportDocument, request),
  createEmailDraft: (request) => ipcRenderer.invoke(IPC_CHANNELS.emailDraft, request),
  getDriveStatus: () => ipcRenderer.invoke(IPC_CHANNELS.driveStatus),
  uploadToDrive: (request) => ipcRenderer.invoke(IPC_CHANNELS.driveUpload, request),
  pickDriveFolder: () => ipcRenderer.invoke(IPC_CHANNELS.drivePickFolder),
  cancelDriveAuth: () => ipcRenderer.invoke(IPC_CHANNELS.driveCancelAuth),
  disconnectDrive: () => ipcRenderer.invoke(IPC_CHANNELS.driveDisconnect),
  openDriveFile: (request) => ipcRenderer.invoke(IPC_CHANNELS.driveOpenFile, request)
}

contextBridge.exposeInMainWorld('api', api)
