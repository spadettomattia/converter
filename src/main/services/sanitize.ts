import sanitizeHtml, { type IOptions } from 'sanitize-html'

export interface SanitizedHtml {
  readonly html: string
  readonly hasBlockedRemoteImages: boolean
}

const ALLOWED_TAGS: ReadonlyArray<string> = [
  'p',
  'div',
  'span',
  'br',
  'hr',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'sub',
  'sup',
  'small',
  'a',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'td',
  'th',
  'caption',
  'colgroup',
  'col',
  'img',
  'center',
  'font',
  'style'
]

const NON_TEXT_TAGS: ReadonlyArray<string> = [
  'script',
  'iframe',
  'object',
  'embed',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'option',
  'svg',
  'math',
  'link',
  'meta',
  'base',
  'title',
  'noscript',
  'template'
]

const CELL_ATTRIBUTES = ['colspan', 'rowspan', 'align', 'valign', 'width', 'height', 'bgcolor']

const ALLOWED_ATTRIBUTES: Record<string, string[]> = {
  a: ['href', 'title'],
  img: ['src', 'alt', 'width', 'height', 'title', 'border'],
  td: CELL_ATTRIBUTES,
  th: CELL_ATTRIBUTES,
  tr: ['valign', 'height', 'bgcolor'],
  table: ['width', 'height', 'align', 'cellpadding', 'cellspacing', 'border', 'bgcolor'],
  col: ['span', 'width'],
  colgroup: ['span', 'width'],
  font: ['color', 'size', 'face'],
  '*': ['style', 'align', 'dir', 'class']
}

const SAFE_STYLE_VALUE = /^(?!.*(?:url\(|expression\(|javascript:|@import|\\)).+$/is

const STYLESHEET_URL = /url\s*\((?:\s*"[^"]*"|\s*'[^']*'|[^)]*)\s*\)?/gi

const UNSAFE_STYLESHEET_TOKEN =
  /url\s*\(|image-set\s*\(|expression\s*\(|javascript\s*:|@import|behavior\s*:|-moz-binding/gi

const STYLESHEET = /(<style>)([\s\S]*?)(<\/style>)/gi

const SAFE_STYLE_PROPERTIES: ReadonlyArray<string> = [
  'color',
  'background',
  'background-color',
  'font',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'font-variant',
  'letter-spacing',
  'word-spacing',
  'text-decoration',
  'text-align',
  'text-indent',
  'text-transform',
  'text-overflow',
  'vertical-align',
  'line-height',
  'direction',
  'margin',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'padding',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'border',
  'border-top',
  'border-right',
  'border-bottom',
  'border-left',
  'border-color',
  'border-style',
  'border-width',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
  'border-top-style',
  'border-right-style',
  'border-bottom-style',
  'border-left-style',
  'border-top-width',
  'border-right-width',
  'border-bottom-width',
  'border-left-width',
  'border-radius',
  'border-top-left-radius',
  'border-top-right-radius',
  'border-bottom-right-radius',
  'border-bottom-left-radius',
  'border-collapse',
  'border-spacing',
  'table-layout',
  'width',
  'min-width',
  'max-width',
  'height',
  'min-height',
  'max-height',
  'box-sizing',
  'display',
  'float',
  'clear',
  'overflow',
  'overflow-x',
  'overflow-y',
  'opacity',
  'visibility',
  'list-style',
  'list-style-type',
  'list-style-position',
  'white-space',
  'word-break',
  'word-wrap',
  'overflow-wrap'
]

const ALLOWED_STYLES: Record<string, Record<string, RegExp[]>> = {
  '*': Object.fromEntries(SAFE_STYLE_PROPERTIES.map((property) => [property, [SAFE_STYLE_VALUE]]))
}

const REMOTE_SOURCE = /^\s*(?:https?:)?\/\//i
const CID_SOURCE = /^\s*cid:/i
const SAFE_DATA_IMAGE = /^data:image\/(?:png|jpeg|gif|webp|bmp)[;,]/i

function neutralizeStylesheet(css: string): string {
  return css
    .replace(/\\/g, '')
    .replace(STYLESHEET_URL, 'none')
    .replace(UNSAFE_STYLESHEET_TOKEN, (token) => (token.startsWith('@') ? '@blocked' : 'blocked'))
}

function neutralizeStylesheets(html: string): string {
  return html.replace(
    STYLESHEET,
    (_match, open: string, css: string, close: string) => open + neutralizeStylesheet(css) + close
  )
}

function bodyAsDiv(attribs: Record<string, string>): Record<string, string> {
  const { bgcolor, style, ...rest } = attribs
  const background = bgcolor ? `background-color:${bgcolor};` : ''
  const merged = `${background}${style ?? ''}`
  return merged ? { ...rest, style: merged } : rest
}

function normalizeContentId(value: string): string {
  return value.trim().replace(/^<|>$/g, '').toLowerCase()
}

function resolveImageSource(
  source: string,
  inlineImages: ReadonlyMap<string, string>
): { readonly source: string; readonly remote: boolean } {
  if (REMOTE_SOURCE.test(source)) {
    return { source: '', remote: true }
  }
  if (CID_SOURCE.test(source)) {
    const resolved = inlineImages.get(normalizeContentId(source.replace(CID_SOURCE, '')))
    return { source: resolved ?? '', remote: false }
  }
  return { source, remote: false }
}

export function sanitizeEmailHtml(
  html: string,
  inlineImages: ReadonlyMap<string, string>
): SanitizedHtml {
  const normalizedImages = new Map(
    [...inlineImages].map(([id, uri]) => [normalizeContentId(id), uri])
  )
  const remoteImages = { blocked: false }

  const options: IOptions = {
    allowedTags: [...ALLOWED_TAGS],
    allowedAttributes: ALLOWED_ATTRIBUTES,
    allowedStyles: ALLOWED_STYLES,
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { img: ['data'] },
    allowProtocolRelative: false,
    allowVulnerableTags: true,
    nonTextTags: [...NON_TEXT_TAGS],
    transformTags: {
      body: (_tagName, attribs) => ({ tagName: 'div', attribs: bodyAsDiv(attribs) }),
      img: (tagName, attribs) => {
        const { source, remote } = resolveImageSource(attribs.src ?? '', normalizedImages)
        remoteImages.blocked = remoteImages.blocked || remote
        const safe = SAFE_DATA_IMAGE.test(source) ? source : ''
        return { tagName, attribs: { ...attribs, src: safe } }
      }
    },
    exclusiveFilter: (frame) => frame.tag === 'img' && !frame.attribs.src
  }

  return {
    html: neutralizeStylesheets(sanitizeHtml(html, options)),
    hasBlockedRemoteImages: remoteImages.blocked
  }
}
