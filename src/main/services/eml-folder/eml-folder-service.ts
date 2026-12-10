import type { EmlFolderEntry, EmlFolderListing } from '../../../shared/ipc'
import type { ExpectedFile } from '../eml-file-reader'
import type { ListedEml } from './eml-folder-listing'

export const DOWNLOADS_LABEL = 'Download'
export const FALLBACK_FOLDER_LABEL = 'Cartella'

export type ResolvedEmlEntry = ExpectedFile & { readonly path: string }

export type EmlFolderServiceDeps = {
  readonly downloadsPath: string
  readonly listFolder: (folder: string) => Promise<ReadonlyArray<ListedEml>>
  readonly folderName: (path: string) => string
  readonly newId: () => string
}

export interface EmlFolderService {
  readonly list: () => Promise<EmlFolderListing>
  readonly choose: (pickDirectory: () => Promise<string | null>) => Promise<EmlFolderListing | null>
  readonly useDownloads: () => Promise<EmlFolderListing>
  readonly resolveEntry: (entryId: string) => ResolvedEmlEntry | null
}

function toEntry(id: string, file: ListedEml): EmlFolderEntry {
  return {
    id,
    fileName: file.fileName,
    subject: file.subject,
    from: file.from,
    date: file.date,
    attachments: file.attachments,
    size: file.size,
    modifiedAt: file.modifiedAt
  }
}

export function createEmlFolderService(deps: EmlFolderServiceDeps): EmlFolderService {
  const state: {
    current: string
    generation: number
    entries: ReadonlyMap<string, ResolvedEmlEntry>
    latest: Promise<EmlFolderListing> | null
  } = {
    current: deps.downloadsPath,
    generation: 0,
    entries: new Map(),
    latest: null
  }

  async function buildListing(folder: string, generation: number): Promise<EmlFolderListing> {
    const files = await deps.listFolder(folder)
    if (generation !== state.generation && state.latest) {
      return state.latest
    }
    const identified = files.map((file) => ({ id: deps.newId(), file }))
    state.entries = new Map(
      identified.map(({ id, file }) => [id, { path: file.path, folder, identity: file.identity }])
    )
    const isDownloads = folder === deps.downloadsPath
    return {
      folderLabel: isDownloads ? DOWNLOADS_LABEL : deps.folderName(folder) || FALLBACK_FOLDER_LABEL,
      isDownloads,
      entries: identified.map(({ id, file }) => toEntry(id, file))
    }
  }

  function listFolder(folder: string): Promise<EmlFolderListing> {
    state.current = folder
    state.generation += 1
    const listing = buildListing(folder, state.generation)
    state.latest = listing
    return listing
  }

  return {
    list: () => listFolder(state.current),
    async choose(pickDirectory) {
      const chosen = await pickDirectory()
      return chosen === null ? null : listFolder(chosen)
    },
    useDownloads: () => listFolder(deps.downloadsPath),
    resolveEntry: (entryId) => state.entries.get(entryId) ?? null
  }
}
