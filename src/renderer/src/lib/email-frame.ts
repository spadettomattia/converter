import type { EmailDocument } from '@shared/email'

const CONTENT_SECURITY_POLICY = "default-src 'none'; img-src data:; style-src 'unsafe-inline'"

const BASE_STYLES = [
  'html { color-scheme: light; background: #ffffff; overflow-y: hidden; }',
  'body { margin: 0; padding: 16px; color: #222222; background: #ffffff;',
  '  font-family: Arial, Helvetica, sans-serif; font-size: 14px; line-height: 1.5;',
  '  overflow-wrap: break-word; }',
  'img { max-width: 100%; height: auto; }',
  'pre { white-space: pre-wrap; }',
  'a { color: #1a5fb4; }'
].join('\n')

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character])
}

function plainTextHtml(text: string): string {
  return `<div style="white-space: pre-wrap">${escapeHtml(text.trim())}</div>`
}

export function emailBodyHtml(document: EmailDocument): string {
  return document.html.trim() ? document.html : plainTextHtml(document.text)
}

export function buildEmailFramePage(bodyHtml: string): string {
  return [
    '<!doctype html>',
    '<html><head>',
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}">`,
    '<base target="_blank">',
    `<style>${BASE_STYLES}</style>`,
    '</head><body>',
    bodyHtml,
    '</body></html>'
  ].join('')
}
