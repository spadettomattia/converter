import { contextBridge, ipcRenderer } from 'electron'

import type { RendererApi } from '@shared/api'
import { IPC_CHANNELS } from '@shared/ipc'

const api: RendererApi = {
  parseEmlFiles: (files) => ipcRenderer.invoke(IPC_CHANNELS.parseEml, files),
  openEmlDialog: () => ipcRenderer.invoke(IPC_CHANNELS.openEmlDialog),
  removeEmail: (emailId) => ipcRenderer.invoke(IPC_CHANNELS.removeEmail, { emailId }),
  exportDocument: (request) => ipcRenderer.invoke(IPC_CHANNELS.exportDocument, request)
}

contextBridge.exposeInMainWorld('api', api)
