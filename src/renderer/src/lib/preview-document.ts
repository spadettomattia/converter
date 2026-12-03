const PREVIEW_STYLE =
  "body{margin:12px;background:#fff;color:#1a1a1c;font:13px/1.5 'Segoe UI',system-ui,sans-serif;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%}"

const PREVIEW_POLICY = "default-src 'none'; img-src data:; style-src 'unsafe-inline'"

export function buildPreviewDocument(sanitizedHtml: string): string {
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${PREVIEW_POLICY}"><style>${PREVIEW_STYLE}</style><body>${sanitizedHtml}</body>`
}
