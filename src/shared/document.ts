export type DocAttrs = Readonly<Record<string, unknown>>

export type DocMark = {
  readonly type: string
  readonly attrs?: DocAttrs
}

export type DocNode = {
  readonly type: string
  readonly attrs?: DocAttrs
  readonly content?: ReadonlyArray<DocNode>
  readonly marks?: ReadonlyArray<DocMark>
  readonly text?: string
}
