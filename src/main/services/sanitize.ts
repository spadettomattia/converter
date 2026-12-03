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
  'font'
]

const NON_TEXT_TAGS: ReadonlyArray<string> = [
  'script',
  'style',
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
  'head',
  'title',
  'noscript',
  'template'
]

const CELL_ATTRIBUTES = ['colspan', 'rowspan', 'align', 'valign', 'width', 'height']

const ALLOWED_ATTRIBUTES: Record<string, string[]> = {
  a: ['href', 'title'],
  img: ['src', 'alt', 'width', 'height', 'title'],
  td: CELL_ATTRIBUTES,
  th: CELL_ATTRIBUTES,
  table: ['width', 'align', 'cellpadding', 'cellspacing', 'border'],
  col: ['span', 'width'],
  font: ['color', 'size', 'face'],
  '*': ['style', 'align', 'dir']
}

const SAFE_STYLE_VALUE = /^(?!.*(?:url\(|expression\(|javascript:|@import|\\)).+$/is

const SAFE_STYLE_PROPERTIES: ReadonlyArray<string> = [
  'color',
  'background-color',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'text-decoration',
  'text-align',
  'vertical-align',
  'line-height',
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
  'border-collapse',
  'width',
  'max-width',
  'height',
  'display',
  'white-space'
]

const ALLOWED_STYLES: Record<string, Record<string, RegExp[]>> = {
  '*': Object.fromEntries(SAFE_STYLE_PROPERTIES.map((property) => [property, [SAFE_STYLE_VALUE]]))
}

const REMOTE_SOURCE = /^\s*(?:https?:)?\/\//i
const CID_SOURCE = /^\s*cid:/i
const SAFE_DATA_IMAGE = /^data:image\/(?:png|jpeg|gif|webp|bmp)[;,]/i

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
    nonTextTags: [...NON_TEXT_TAGS],
    transformTags: {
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
    html: sanitizeHtml(html, options),
    hasBlockedRemoteImages: remoteImages.blocked
  }
}
