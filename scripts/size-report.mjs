import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { listPackage, statFile } from '@electron/asar'

const ROOT = resolve(import.meta.dirname, '..')
const DIST_DIR = join(ROOT, 'dist')
const UNPACKED_DIR = join(DIST_DIR, 'win-unpacked')
const ASAR_PATH = join(UNPACKED_DIR, 'resources', 'app.asar')
const RENDERER_ASSETS_DIR = join(ROOT, 'out', 'renderer', 'assets')
const MAIN_DIR = join(ROOT, 'out', 'main')
const BYTES_PER_MB = 1024 * 1024
const LARGEST_ASSETS_SHOWN = 8

const BUDGET_FLAG = '--budget-mb='

function formatMegabytes(bytes) {
  return `${(bytes / BYTES_PER_MB).toFixed(2)} MB`
}

function directorySize(path) {
  return readdirSync(path, { withFileTypes: true }).reduce((total, entry) => {
    const entryPath = join(path, entry.name)
    return total + (entry.isDirectory() ? directorySize(entryPath) : statSync(entryPath).size)
  }, 0)
}

function listFiles(path) {
  if (!existsSync(path)) return []
  return readdirSync(path, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => ({ name: entry.name, size: statSync(join(path, entry.name)).size }))
}

function findInstaller() {
  const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  const name = `Converti-Setup-${version}.exe`
  const path = join(DIST_DIR, name)
  return existsSync(path) ? { name, size: statSync(path).size } : undefined
}

function asarStats() {
  if (!existsSync(ASAR_PATH)) return undefined
  const entries = listPackage(ASAR_PATH, { isPack: false })
  const files = entries.filter((entry) => !('files' in statFile(ASAR_PATH, entry.slice(1), false)))
  const nodeModules = files.filter((entry) => /[\\/]node_modules[\\/]/.test(entry))
  return { size: statSync(ASAR_PATH).size, files: files.length, nodeModules: nodeModules.length }
}

function collectRows() {
  const installer = findInstaller()
  const asar = asarStats()
  const rendererAssets = listFiles(RENDERER_ASSETS_DIR).sort((a, b) => b.size - a.size)
  const mainFiles = listFiles(MAIN_DIR)
  return [
    ['Installer', installer ? `${formatMegabytes(installer.size)} (${installer.name})` : 'missing'],
    [
      'win-unpacked',
      existsSync(UNPACKED_DIR) ? formatMegabytes(directorySize(UNPACKED_DIR)) : 'missing'
    ],
    ['app.asar', asar ? formatMegabytes(asar.size) : 'missing'],
    ['app.asar files', asar ? String(asar.files) : 'missing'],
    ['app.asar node_modules files', asar ? String(asar.nodeModules) : 'missing'],
    ['out/main', formatMegabytes(mainFiles.reduce((total, file) => total + file.size, 0))],
    ...rendererAssets
      .slice(0, LARGEST_ASSETS_SHOWN)
      .map((file) => [`renderer ${file.name}`, formatMegabytes(file.size)])
  ].map(([label, value]) => ({ label, value, installerSize: installer?.size }))
}

function readBudget() {
  const flag = process.argv.find((argument) => argument.startsWith(BUDGET_FLAG))
  if (!flag) return undefined
  const budget = Number(flag.slice(BUDGET_FLAG.length))
  if (!Number.isFinite(budget) || budget <= 0) {
    throw new Error(`Invalid installer budget: ${flag}`)
  }
  return budget
}

function main() {
  const budget = readBudget()
  const rows = collectRows()
  const width = Math.max(...rows.map((row) => row.label.length))
  rows.forEach((row) => console.log(`${row.label.padEnd(width)}  ${row.value}`))
  const installerSize = rows[0].installerSize
  if (budget === undefined) return
  if (installerSize === undefined) {
    console.error('Installer not found: run npm run build:win first')
    process.exitCode = 1
    return
  }
  if (installerSize > budget * BYTES_PER_MB) {
    console.error(`Installer ${formatMegabytes(installerSize)} exceeds the ${budget} MB budget`)
    process.exitCode = 1
  }
}

main()
