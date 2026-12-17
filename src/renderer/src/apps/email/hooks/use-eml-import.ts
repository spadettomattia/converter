import { useCallback, useRef, type Dispatch } from 'react'

import type { EmlFileEntry, EmlParseResult } from '@shared/ipc'
import { MAX_EML_SIZE_BYTES, MAX_FILES_PER_REQUEST } from '@shared/limits'

import { toImportedFile, type AppAction, type ImportedFile } from '@renderer/state/app-state'

type PendingFile = { readonly key: string; readonly file: File }

function chunk<T>(items: ReadonlyArray<T>, size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size)
  )
}

function failed(key: string, file: File, reason: 'too-large' | 'invalid'): ImportedFile {
  return { key, name: file.name, size: file.size, status: 'error', reason }
}

async function toEntry(file: File): Promise<EmlFileEntry> {
  return { name: file.name, data: new Uint8Array(await file.arrayBuffer()) }
}

async function parseBatch(
  batch: ReadonlyArray<PendingFile>,
  dispatch: Dispatch<AppAction>
): Promise<void> {
  try {
    const entries = await Promise.all(batch.map(({ file }) => toEntry(file)))
    const results: EmlParseResult[] = await window.api.parseEmlFiles(entries)
    batch.forEach(({ key, file }, index) => {
      const result = results[index]
      dispatch({
        type: 'file-resolved',
        file: result ? toImportedFile(key, result) : failed(key, file, 'invalid')
      })
    })
  } catch {
    batch.forEach(({ key, file }) =>
      dispatch({ type: 'file-resolved', file: failed(key, file, 'invalid') })
    )
  }
}

export function useEmlImport(dispatch: Dispatch<AppAction>): {
  readonly importFiles: (files: ReadonlyArray<File>) => Promise<void>
  readonly browseFiles: () => Promise<void>
} {
  const counter = useRef(0)

  const nextKey = useCallback((): string => {
    counter.current += 1
    return `file-${counter.current}`
  }, [])

  const importFiles = useCallback(
    async (files: ReadonlyArray<File>): Promise<void> => {
      const pending: PendingFile[] = files.map((file) => ({ key: nextKey(), file }))
      dispatch({
        type: 'files-added',
        files: pending.map(({ key, file }) => ({
          key,
          name: file.name,
          size: file.size,
          status: 'loading'
        }))
      })

      const oversize = pending.filter(({ file }) => file.size > MAX_EML_SIZE_BYTES)
      oversize.forEach(({ key, file }) =>
        dispatch({ type: 'file-resolved', file: failed(key, file, 'too-large') })
      )
      const sendable = pending.filter((item) => !oversize.includes(item))
      for (const batch of chunk(sendable, MAX_FILES_PER_REQUEST)) {
        await parseBatch(batch, dispatch)
      }
    },
    [dispatch, nextKey]
  )

  const browseFiles = useCallback(async (): Promise<void> => {
    try {
      const results = await window.api.openEmlDialog()
      if (results.length > 0) {
        dispatch({
          type: 'files-added',
          files: results.map((result) => toImportedFile(nextKey(), result))
        })
      }
    } catch {
      dispatch({
        type: 'files-added',
        files: [
          { key: nextKey(), name: 'File selezionato', size: 0, status: 'error', reason: 'invalid' }
        ]
      })
    }
  }, [dispatch, nextKey])

  return { importFiles, browseFiles }
}
