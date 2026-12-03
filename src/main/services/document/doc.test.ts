import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import {
  convertDocxToDoc,
  DocConverterUnavailableError,
  type DocConverterDeps,
  type ExecFileFn
} from './doc'

const TEMP_ROOT = join('C:', 'tmp')
const WORK_DIR = join(TEMP_ROOT, 'eml-doc-1')
const SYSTEM_ROOT = join('D:', 'Win')
const POWERSHELL = join(SYSTEM_ROOT, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
const SOFFICE = join('C:', 'Program Files', 'LibreOffice', 'program', 'soffice.exe')

type Harness = {
  readonly deps: DocConverterDeps
  readonly execFile: ReturnType<typeof vi.fn<ExecFileFn>>
  readonly rm: ReturnType<typeof vi.fn>
  readonly writeFile: ReturnType<typeof vi.fn>
  readonly logError: ReturnType<typeof vi.fn>
}

function harness(options: {
  readonly execFile?: ExecFileFn
  readonly existing?: ReadonlyArray<string>
  readonly env?: Readonly<Record<string, string | undefined>>
}): Harness {
  const execFile = vi.fn<ExecFileFn>(options.execFile ?? (async () => undefined))
  const rm = vi.fn(async () => undefined)
  const writeFile = vi.fn(async () => undefined)
  const logError = vi.fn()
  const deps: DocConverterDeps = {
    execFile,
    mkdtemp: async () => WORK_DIR,
    writeFile,
    readFile: async () => new Uint8Array([0xd0, 0xcf]),
    rm,
    exists: async (path) => (options.existing ?? []).includes(path),
    tempDir: TEMP_ROOT,
    programFilesDirs: [join('C:', 'Program Files')],
    env: options.env ?? { PATH: 'x', SystemRoot: SYSTEM_ROOT },
    logError
  }
  return { deps, execFile, rm, writeFile, logError }
}

const SOURCE = join(WORK_DIR, 'document.docx')
const TARGET = join(WORK_DIR, 'document.doc')

describe('convertDocxToDoc', () => {
  it('converts through Word with the paths only in the environment', async () => {
    const { deps, execFile, rm } = harness({})

    const result = await convertDocxToDoc(new Uint8Array([1]), deps)

    expect(Array.from(result)).toEqual([0xd0, 0xcf])
    expect(execFile).toHaveBeenCalledTimes(1)
    const [file, args, options] = execFile.mock.calls[0]
    expect(file).toBe(POWERSHELL)
    expect(args.slice(0, 6)).toEqual([
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-Command',
      expect.any(String)
    ])
    expect(args.join(' ')).not.toContain(SOURCE)
    expect(args.join(' ')).not.toContain(TARGET)
    expect(options.env).toMatchObject({
      EML_CONVERTER_SOURCE: SOURCE,
      EML_CONVERTER_TARGET: TARGET
    })
    expect(options.windowsHide).toBe(true)
    expect(rm).toHaveBeenCalledWith(WORK_DIR, { recursive: true, force: true })
  })

  it('drives Word read-only, invisible and always quits it', async () => {
    const { deps, execFile } = harness({})

    await convertDocxToDoc(new Uint8Array([1]), deps)

    const script = execFile.mock.calls[0][1][5]
    expect(script).toContain('$env:EML_CONVERTER_SOURCE')
    expect(script).toContain('$env:EML_CONVERTER_TARGET')
    expect(script).toContain('DisplayAlerts = 0')
    expect(script).toContain('SaveAs2')
    expect(script).toContain('finally')
    expect(script).toContain('Quit(')
  })

  it('falls back to LibreOffice when Word fails', async () => {
    const calls: string[] = []
    const { deps, execFile, rm } = harness({
      existing: [SOFFICE],
      execFile: async (file) => {
        calls.push(file)
        if (file === POWERSHELL) throw new Error('no word')
      }
    })

    await convertDocxToDoc(new Uint8Array([1]), deps)

    expect(calls).toEqual([POWERSHELL, SOFFICE])
    expect(execFile.mock.calls[1][1]).toEqual([
      '--headless',
      '--convert-to',
      'doc',
      '--outdir',
      WORK_DIR,
      SOURCE
    ])
    expect(rm).toHaveBeenCalledWith(WORK_DIR, { recursive: true, force: true })
  })

  it('throws DocConverterUnavailableError when neither converter works and cleans up', async () => {
    const { deps, rm } = harness({
      execFile: async () => {
        throw new Error('fail')
      }
    })

    await expect(convertDocxToDoc(new Uint8Array([1]), deps)).rejects.toBeInstanceOf(
      DocConverterUnavailableError
    )
    expect(rm).toHaveBeenCalledWith(WORK_DIR, { recursive: true, force: true })
  })

  it('throws DocConverterUnavailableError when LibreOffice also fails', async () => {
    const { deps } = harness({
      existing: [SOFFICE],
      execFile: async () => {
        throw new Error('fail')
      }
    })

    await expect(convertDocxToDoc(new Uint8Array([1]), deps)).rejects.toBeInstanceOf(
      DocConverterUnavailableError
    )
  })

  it('cleans up when writing the source fails', async () => {
    const { deps, rm, writeFile } = harness({})
    writeFile.mockRejectedValueOnce(new Error('disk full'))

    await expect(convertDocxToDoc(new Uint8Array([1]), deps)).rejects.toThrow('disk full')
    expect(rm).toHaveBeenCalledWith(WORK_DIR, { recursive: true, force: true })
  })

  it('falls back to C:\\Windows when SystemRoot is not set', async () => {
    const { deps, execFile } = harness({ env: { PATH: 'x' } })

    await convertDocxToDoc(new Uint8Array([1]), deps)

    expect(execFile.mock.calls[0][0]).toBe(
      join('C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    )
  })

  it('keeps the original error and logs when the cleanup fails after a conversion error', async () => {
    const { deps, rm, logError } = harness({
      execFile: async () => {
        throw new Error('timed out')
      }
    })
    const cleanupError = new Error('EBUSY')
    rm.mockRejectedValueOnce(cleanupError)

    await expect(convertDocxToDoc(new Uint8Array([1]), deps)).rejects.toBeInstanceOf(
      DocConverterUnavailableError
    )
    expect(rm).toHaveBeenCalledTimes(1)
    expect(logError).toHaveBeenCalledWith(cleanupError)
  })

  it('returns the converted document and logs when only the cleanup fails', async () => {
    const { deps, rm, logError } = harness({})
    rm.mockRejectedValueOnce(new Error('EBUSY'))

    const result = await convertDocxToDoc(new Uint8Array([1]), deps)

    expect(Array.from(result)).toEqual([0xd0, 0xcf])
    expect(logError).toHaveBeenCalledTimes(1)
  })
})
