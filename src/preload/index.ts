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
  getDriveStatus: () => ipcRenderer.invoke(IPC_CHANNELS.driveStatus),
  uploadFormToDrive: (request) => ipcRenderer.invoke(IPC_CHANNELS.driveUploadForm, request),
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
  renameDriveItem: (request) => ipcRenderer.invoke(IPC_CHANNELS.driveRename, request),
  readDriveDocument: (request) => ipcRenderer.invoke(IPC_CHANNELS.driveReadDocument, request),
  getDriveHistory: () => ipcRenderer.invoke(IPC_CHANNELS.driveHistory),
  getDriveContacts: () => ipcRenderer.invoke(IPC_CHANNELS.driveContacts),
  getDriveCloudStatus: (request) => ipcRenderer.invoke(IPC_CHANNELS.driveCloudStatus, request),
  openAttachment: (request) => ipcRenderer.invoke(IPC_CHANNELS.openAttachment, request),
  getMailboxStatus: () => ipcRenderer.invoke(IPC_CHANNELS.mailboxStatus),
  connectMailbox: (input) => ipcRenderer.invoke(IPC_CHANNELS.mailboxConnect, input),
  disconnectMailbox: () => ipcRenderer.invoke(IPC_CHANNELS.mailboxDisconnect),
  listMailboxFolders: () => ipcRenderer.invoke(IPC_CHANNELS.mailboxFolders),
  selectMailboxFolder: (request) => ipcRenderer.invoke(IPC_CHANNELS.mailboxSelectFolder, request),
  listMailbox: (request) => ipcRenderer.invoke(IPC_CHANNELS.mailboxList, request),
  openMailboxMessage: (entryId) => ipcRenderer.invoke(IPC_CHANNELS.mailboxOpen, { entryId }),
  getMailboxContacts: () => ipcRenderer.invoke(IPC_CHANNELS.mailboxContacts),
  getUpdateState: () => ipcRenderer.invoke(IPC_CHANNELS.updateState),
  downloadUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.updateDownload),
  installUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.updateInstall),
  listTemplates: () => ipcRenderer.invoke(IPC_CHANNELS.templatesList),
  importTemplate: () => ipcRenderer.invoke(IPC_CHANNELS.templatesImport),
  importTemplateFile: (request) => ipcRenderer.invoke(IPC_CHANNELS.templatesImportFile, request),
  getTemplate: (request) => ipcRenderer.invoke(IPC_CHANNELS.templatesGet, request),
  saveTemplate: (request) => ipcRenderer.invoke(IPC_CHANNELS.templatesSave, request),
  removeTemplate: (request) => ipcRenderer.invoke(IPC_CHANNELS.templatesRemove, request),
  previewTemplate: (request) => ipcRenderer.invoke(IPC_CHANNELS.templatesPreview, request),
  proposeTemplateNumber: (request) => ipcRenderer.invoke(IPC_CHANNELS.templatesNumber, request),
  fillTemplate: (request) => ipcRenderer.invoke(IPC_CHANNELS.templatesFill, request),
  duplicateTemplate: (request) => ipcRenderer.invoke(IPC_CHANNELS.templatesDuplicate, request),
  listActivity: (request) => ipcRenderer.invoke(IPC_CHANNELS.activityList, request ?? {}),
  clearActivity: () => ipcRenderer.invoke(IPC_CHANNELS.activityClear),
  setTheme: (mode) => ipcRenderer.invoke(IPC_CHANNELS.themeSet, mode),
  dimTitleBar: (dimmed) => ipcRenderer.invoke(IPC_CHANNELS.titleBarDim, dimmed),
  onUpdateProgress: (listener) => {
    const handler = (_event: unknown, payload: unknown): void => {
      if (typeof payload === 'number') {
        listener(payload)
      }
    }
    ipcRenderer.on(IPC_CHANNELS.updateProgress, handler)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.updateProgress, handler)
    }
  },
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
