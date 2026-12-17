import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import type { Plugin } from 'vite'

const sharedAlias = { '@shared': resolve('src/shared') }

const DEV_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "connect-src 'self' ws://localhost:* http://localhost:*",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-src 'none'"
].join('; ')

const devContentSecurityPolicy: Plugin = {
  name: 'dev-content-security-policy',
  apply: 'serve',
  transformIndexHtml(html) {
    return html.replace(
      /(http-equiv="Content-Security-Policy"\s+content=")[^"]*(")/,
      `$1${DEV_CSP}$2`
    )
  }
}

const materialSymbolsSubset: Plugin = {
  name: 'material-symbols-subset',
  buildStart() {
    execFileSync(process.execPath, [resolve('scripts/subset-icons.mjs')], { stdio: 'inherit' })
  }
}

export default defineConfig({
  main: {
    resolve: { alias: sharedAlias },
    build: { externalizeDeps: false }
  },
  preload: {
    resolve: { alias: sharedAlias },
    build: { externalizeDeps: false }
  },
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src'),
        ...sharedAlias
      }
    },
    plugins: [materialSymbolsSubset, react(), tailwindcss(), devContentSecurityPolicy]
  }
})
