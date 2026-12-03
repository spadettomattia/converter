import { escapeHtml } from './html-escape'

const CONTENT_SECURITY_POLICY = "default-src 'none'; img-src data:; style-src 'unsafe-inline'"

const PRINT_STYLES = `
@page { size: A4 }
html { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11pt; line-height: 1.5; color: #111 }
body { margin: 0 }
h1, h2, h3, h4, h5, h6 { line-height: 1.25; margin: 1.1em 0 0.4em; page-break-after: avoid }
h1 { font-size: 20pt }
h2 { font-size: 16pt }
h3 { font-size: 13pt }
h4, h5, h6 { font-size: 11pt }
p { margin: 0 0 0.6em }
ul, ol { margin: 0 0 0.6em; padding-left: 1.6em }
blockquote { margin: 0 0 0.6em; padding-left: 1em; border-left: 3px solid #c9c9c9; color: #444 }
pre { background: #f4f4f4; padding: 0.6em; white-space: pre-wrap; font-family: Consolas, monospace; font-size: 10pt }
code { font-family: Consolas, monospace }
a { color: #0563c1 }
hr { border: 0; border-top: 1px solid #999; margin: 1em 0 }
table { border-collapse: collapse; width: 100%; margin: 0 0 0.8em }
th, td { border: 1px solid #888; padding: 4px 6px; vertical-align: top; text-align: left }
th { background: #f0f0f0 }
tr, img { page-break-inside: avoid }
img { max-width: 100%; height: auto }
`

export function buildPrintDocument(bodyHtml: string, title: string): string {
  return [
    '<!DOCTYPE html>',
    '<html lang="it">',
    '<head>',
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}">`,
    `<title>${escapeHtml(title)}</title>`,
    `<style>${PRINT_STYLES}</style>`,
    '</head>',
    `<body>${bodyHtml}</body>`,
    '</html>'
  ].join('\n')
}
