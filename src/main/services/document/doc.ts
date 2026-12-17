import { execFile as nodeExecFile } from 'node:child_process'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

import { logSafeError } from '../../log-error'

const SOURCE_ENV_VAR = 'EML_CONVERTER_SOURCE'
const TARGET_ENV_VAR = 'EML_CONVERTER_TARGET'
const CONVERSION_TIMEOUT_MS = 90_000
const WORK_DIR_PREFIX = 'eml-doc-'
const SOURCE_FILE_NAME = 'document.docx'
const TARGET_FILE_NAME = 'document.doc'
const DEFAULT_SYSTEM_ROOT = 'C:\\Windows'
const POWERSHELL_SEGMENTS = ['System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'] as const
const MAC_LIBREOFFICE_SEGMENTS = ['LibreOffice.app', 'Contents', 'MacOS', 'soffice'] as const
const MAC_TEXTUTIL = '/usr/bin/textutil'
const UNAVAILABLE_MESSAGE = 'No converter available for the .doc format'

const WORD_SCRIPT = `
$ErrorActionPreference = 'Stop'
$word = $null
$document = $null
try {
  $word = New-Object -ComObject Word.Application
  $word.Visible = $false
  $word.DisplayAlerts = 0
  $document = $word.Documents.Open($env:${SOURCE_ENV_VAR}, $false, $true)
  $document.SaveAs2($env:${TARGET_ENV_VAR}, 0)
  $document.Close([ref]0)
  $document = $null
} finally {
  if ($null -ne $document) { try { $document.Close([ref]0) } catch { } }
  if ($null -ne $word) {
    try { $word.Quit([ref]0) } catch { }
    [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($word)
  }
}
`

export class DocConverterUnavailableError extends Error {
  constructor(cause?: unknown) {
    super(UNAVAILABLE_MESSAGE, { cause })
    this.name = 'DocConverterUnavailableError'
  }
}

export type ExecFileOptions = {
  readonly env: Readonly<Record<string, string | undefined>>
  readonly windowsHide: boolean
  readonly timeout: number
}

export type ExecFileFn = (
  file: string,
  args: ReadonlyArray<string>,
  options: ExecFileOptions
) => Promise<unknown>

export type DocConverterDeps = {
  readonly execFile: ExecFileFn
  readonly mkdtemp: (prefix: string) => Promise<string>
  readonly writeFile: (path: string, data: Uint8Array) => Promise<void>
  readonly readFile: (path: string) => Promise<Uint8Array>
  readonly rm: (path: string, options: { recursive: boolean; force: boolean }) => Promise<void>
  readonly exists: (path: string) => Promise<boolean>
  readonly tempDir: string
  readonly platform: NodeJS.Platform
  readonly programFilesDirs: ReadonlyArray<string>
  readonly macApplicationDirs: ReadonlyArray<string>
  readonly env: Readonly<Record<string, string | undefined>>
  readonly logError: (error: unknown) => void
}

type Paths = { readonly workDir: string; readonly source: string; readonly target: string }

const promisifiedExecFile = promisify(nodeExecFile)

export function createDocConverterDeps(): DocConverterDeps {
  return {
    execFile: (file, args, options) =>
      promisifiedExecFile(file, [...args], { ...options, env: { ...options.env } }),
    mkdtemp,
    writeFile,
    readFile: async (path) => new Uint8Array(await readFile(path)),
    rm,
    exists: (path) =>
      access(path).then(
        () => true,
        () => false
      ),
    tempDir: tmpdir(),
    platform: process.platform,
    programFilesDirs: [process.env['ProgramFiles'], process.env['ProgramFiles(x86)']].filter(
      (dir): dir is string => Boolean(dir)
    ),
    macApplicationDirs: ['/Applications', join(homedir(), 'Applications')],
    env: process.env,
    logError: (error) => logSafeError('Word conversion cleanup failed', error)
  }
}

function powershellPath(deps: DocConverterDeps): string {
  return join(deps.env['SystemRoot'] ?? DEFAULT_SYSTEM_ROOT, ...POWERSHELL_SEGMENTS)
}

async function convertWithWord(paths: Paths, deps: DocConverterDeps): Promise<void> {
  await deps.execFile(
    powershellPath(deps),
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', WORD_SCRIPT],
    {
      env: { ...deps.env, [SOURCE_ENV_VAR]: paths.source, [TARGET_ENV_VAR]: paths.target },
      windowsHide: true,
      timeout: CONVERSION_TIMEOUT_MS
    }
  )
}

function libreOfficeCandidates(deps: DocConverterDeps): string[] {
  if (deps.platform === 'darwin') {
    return deps.macApplicationDirs.map((dir) => join(dir, ...MAC_LIBREOFFICE_SEGMENTS))
  }
  return deps.programFilesDirs.map((dir) => join(dir, 'LibreOffice', 'program', 'soffice.exe'))
}

async function findLibreOffice(deps: DocConverterDeps): Promise<string | null> {
  for (const candidate of libreOfficeCandidates(deps)) {
    if (await deps.exists(candidate)) {
      return candidate
    }
  }
  return null
}

async function convertWithLibreOffice(
  soffice: string,
  paths: Paths,
  deps: DocConverterDeps
): Promise<void> {
  await deps.execFile(
    soffice,
    ['--headless', '--convert-to', 'doc', '--outdir', paths.workDir, paths.source],
    { env: deps.env, windowsHide: true, timeout: CONVERSION_TIMEOUT_MS }
  )
}

async function convertWithTextutil(paths: Paths, deps: DocConverterDeps): Promise<void> {
  await deps.execFile(MAC_TEXTUTIL, ['-convert', 'doc', '-output', paths.target, paths.source], {
    env: deps.env,
    windowsHide: true,
    timeout: CONVERSION_TIMEOUT_MS
  })
}

async function runMacConverters(paths: Paths, deps: DocConverterDeps): Promise<void> {
  const soffice = await findLibreOffice(deps)
  if (soffice !== null) {
    try {
      await convertWithLibreOffice(soffice, paths, deps)
      return
    } catch {
      // textutil below is the fallback
    }
  }
  try {
    await convertWithTextutil(paths, deps)
  } catch (textutilError) {
    throw new DocConverterUnavailableError(textutilError)
  }
}

async function runConverters(paths: Paths, deps: DocConverterDeps): Promise<void> {
  if (deps.platform === 'darwin') {
    await runMacConverters(paths, deps)
    return
  }
  try {
    await convertWithWord(paths, deps)
    return
  } catch (wordError) {
    const soffice = await findLibreOffice(deps)
    if (soffice === null) {
      throw new DocConverterUnavailableError(wordError)
    }
    try {
      await convertWithLibreOffice(soffice, paths, deps)
    } catch (libreOfficeError) {
      throw new DocConverterUnavailableError(libreOfficeError)
    }
  }
}

async function removeWorkDir(workDir: string, deps: DocConverterDeps): Promise<void> {
  try {
    await deps.rm(workDir, { recursive: true, force: true })
  } catch (error) {
    deps.logError(error)
  }
}

export async function convertDocxToDoc(
  docx: Uint8Array,
  deps: DocConverterDeps = createDocConverterDeps()
): Promise<Uint8Array> {
  const workDir = await deps.mkdtemp(join(deps.tempDir, WORK_DIR_PREFIX))
  const paths: Paths = {
    workDir,
    source: join(workDir, SOURCE_FILE_NAME),
    target: join(workDir, TARGET_FILE_NAME)
  }
  try {
    await deps.writeFile(paths.source, docx)
    await runConverters(paths, deps)
    return await deps.readFile(paths.target)
  } finally {
    await removeWorkDir(workDir, deps)
  }
}
