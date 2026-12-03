import Image from '@tiptap/extension-image'
import { TableKit } from '@tiptap/extension-table'
import StarterKit from '@tiptap/starter-kit'

import { LINK_PROTOCOLS, normalizeLinkUrl } from '@renderer/lib/link-url'

export const editorExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: {
      openOnClick: false,
      autolink: true,
      defaultProtocol: 'https',
      protocols: [...LINK_PROTOCOLS],
      isAllowedUri: (url) => normalizeLinkUrl(url) !== null
    }
  }),
  TableKit.configure({ table: { resizable: false } }),
  Image.configure({ allowBase64: true })
]
