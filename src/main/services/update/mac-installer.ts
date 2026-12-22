import { createHash } from 'node:crypto'
import { mkdir, open, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'

const DOWNLOAD_URL_PREFIX = 'https://github.com/spadettomattia/converter/releases/download/'
const MAX_INSTALLER_BYTES = 500 * 1024 * 1024
const PARTIAL_SUFFIX = '.part'
export const DOWNLOAD_STALL_MS = 60_000

const releaseSchema = z.object({
  version: z
    .string()
    .max(64)
    .regex(/^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/),
  files: z.array(z.unknown())
})
const fileSchema = z.object({
  url: z.string().regex(/^[0-9A-Za-z][0-9A-Za-z.-]*\.dmg$/),
  sha512: z.base64().length(88),
  size: z.int().min(1).max(MAX_INSTALLER_BYTES)
})

export type MacArch = 'arm64' | 'x64'

export type MacInstallerFile = {
  readonly version: string
  readonly fileName: string
  readonly url: string
  readonly sha512: string
  readonly size: number
}

export type MacInstallerDeps = {
  readonly dir: string
  readonly fetch: (url: string, init: { readonly signal: AbortSignal }) => Promise<Response>
}

export type MacInstaller = {
  readonly clean: () => Promise<void>
  readonly download: (
    file: MacInstallerFile,
    onProgress: (fraction: number) => void
  ) => Promise<string>
}

export function findMacInstaller(release: unknown, arch: MacArch): MacInstallerFile | null {
  const parsed = releaseSchema.safeParse(release)
  if (!parsed.success) {
    return null
  }
  const { version, files } = parsed.data
  for (const candidate of files) {
    const file = fileSchema.safeParse(candidate)
    if (file.success && file.data.url.endsWith(`-${arch}.dmg`)) {
      const { url: fileName, sha512, size } = file.data
      return {
        version,
        fileName,
        url: `${DOWNLOAD_URL_PREFIX}v${version}/${fileName}`,
        sha512,
        size
      }
    }
  }
  return null
}

export function createMacInstaller({ dir, fetch }: MacInstallerDeps): MacInstaller {
  const clean = (): Promise<void> => rm(dir, { recursive: true, force: true })

  async function save(
    file: MacInstallerFile,
    path: string,
    onProgress: (fraction: number) => void
  ): Promise<void> {
    const controller = new AbortController()
    const abort = (): void => controller.abort(new Error('The update download stalled'))
    let stall = setTimeout(abort, DOWNLOAD_STALL_MS)
    const hash = createHash('sha512')
    const target = await open(path, 'w')
    let received = 0
    try {
      const response = await fetch(file.url, { signal: controller.signal })
      if (!response.ok || !response.body) {
        throw new Error(`The update download answered ${response.status}`)
      }
      const reader = response.body.getReader()
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
        clearTimeout(stall)
        stall = setTimeout(abort, DOWNLOAD_STALL_MS)
        received += chunk.value.byteLength
        if (received > file.size) {
          throw new Error('The update is larger than expected')
        }
        hash.update(chunk.value)
        await target.writeFile(chunk.value)
        onProgress(received / file.size)
      }
    } finally {
      clearTimeout(stall)
      controller.abort()
      await target.close()
    }
    if (received !== file.size || hash.digest('base64') !== file.sha512) {
      throw new Error('The downloaded update does not match the release')
    }
  }

  return {
    clean,
    async download(file, onProgress) {
      await clean()
      await mkdir(dir, { recursive: true })
      const path = join(dir, file.fileName)
      try {
        await save(file, `${path}${PARTIAL_SUFFIX}`, onProgress)
        await rename(`${path}${PARTIAL_SUFFIX}`, path)
      } catch (error) {
        await clean()
        throw error
      }
      return path
    }
  }
}
