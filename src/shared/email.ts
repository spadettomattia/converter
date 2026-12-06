export interface EmailAddress {
  readonly name: string
  readonly address: string
}

export interface AttachmentMeta {
  readonly id: string
  readonly filename: string
  readonly mimeType: string
  readonly size: number
  readonly inline: boolean
  readonly embedded: boolean
}

export interface AttachedImage {
  readonly id: string
  readonly filename: string
  readonly src: string
}

export interface EmailDocument {
  readonly subject: string
  readonly from: EmailAddress | null
  readonly to: ReadonlyArray<EmailAddress>
  readonly cc: ReadonlyArray<EmailAddress>
  readonly date: string | null
  readonly html: string
  readonly text: string
  readonly attachments: ReadonlyArray<AttachmentMeta>
  readonly attachedImages: ReadonlyArray<AttachedImage>
  readonly hasBlockedRemoteImages: boolean
}
