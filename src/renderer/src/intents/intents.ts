import type { DriveFileRef } from '@renderer/apps/templates/state'
import type { AppId } from '@renderer/shell/history'
import type { ChosenFolder } from '@renderer/state/shared-state'

export type Intent =
  | { readonly type: 'app-opened'; readonly app: AppId }
  | { readonly type: 'email-list-opened' }
  | {
      readonly type: 'drive-folder-opened'
      readonly folder: ChosenFolder
      readonly from: AppId
    }
  | {
      readonly type: 'drive-file-fill-started'
      readonly file: DriveFileRef
      readonly templateId: string
    }
  | { readonly type: 'template-fill-started'; readonly templateId: string }
  | { readonly type: 'template-fill-resumed' }
  | { readonly type: 'template-fill-discarded' }
  | { readonly type: 'template-opened'; readonly id: string }
  | { readonly type: 'templates-opened'; readonly from: AppId }

export type NavigationAction = { readonly type: 'nav-back' } | { readonly type: 'nav-forward' }

export function openApp(app: AppId): Intent {
  return { type: 'app-opened', app }
}

export function chooseEmail(): Intent {
  return { type: 'email-list-opened' }
}

export function openDriveFolder(folder: ChosenFolder, from: AppId): Intent {
  return { type: 'drive-folder-opened', folder, from }
}

export function fillFromDriveFile(file: DriveFileRef, templateId: string): Intent {
  return { type: 'drive-file-fill-started', file, templateId }
}

export function fillTemplate(templateId: string): Intent {
  return { type: 'template-fill-started', templateId }
}

export const resumeTemplateFill: Intent = { type: 'template-fill-resumed' }
export const discardTemplateFill: Intent = { type: 'template-fill-discarded' }

export function openTemplate(id: string): Intent {
  return { type: 'template-opened', id }
}

export function goToTemplates(from: AppId): Intent {
  return { type: 'templates-opened', from }
}

export const goBackAction: NavigationAction = { type: 'nav-back' }
export const goForwardAction: NavigationAction = { type: 'nav-forward' }
