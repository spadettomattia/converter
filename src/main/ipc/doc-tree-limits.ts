import {
  MAX_DOC_ATTR_LENGTH,
  MAX_DOC_CHARS,
  MAX_DOC_DEPTH,
  MAX_DOC_NODES
} from '../../shared/limits'

type PendingNode = { readonly value: unknown; readonly depth: number }

function asRecord(value: unknown): Readonly<Record<string, unknown>> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null
}

function stringLength(value: unknown): number {
  return typeof value === 'string' ? value.length : 0
}

function nodeChars(node: Readonly<Record<string, unknown>>): number {
  const attrs = asRecord(node.attrs)
  return stringLength(node.text) + stringLength(attrs?.src)
}

function childrenOf(node: Readonly<Record<string, unknown>>, depth: number): PendingNode[] {
  const content = node.content
  return Array.isArray(content) ? content.map((value) => ({ value, depth: depth + 1 })) : []
}

export function isWithinDocLimits(root: unknown): boolean {
  const pending: PendingNode[] = [{ value: root, depth: 1 }]
  let nodes = 0
  let chars = 0

  for (let current = pending.pop(); current; current = pending.pop()) {
    const node = asRecord(current.value)
    nodes += 1
    if (!node || nodes > MAX_DOC_NODES || current.depth > MAX_DOC_DEPTH) {
      return false
    }
    chars += nodeChars(node)
    if (chars > MAX_DOC_CHARS || stringLength(asRecord(node.attrs)?.src) > MAX_DOC_ATTR_LENGTH) {
      return false
    }
    pending.push(...childrenOf(node, current.depth))
  }
  return true
}
