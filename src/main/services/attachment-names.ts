import { MAX_LISTED_ATTACHMENT_NAME_LENGTH, MAX_LISTED_ATTACHMENTS } from '../../shared/limits'
import { cleanText } from './clean-text'

export function cleanAttachmentNames(names: ReadonlyArray<string>): ReadonlyArray<string> {
  return names
    .map((name) => cleanText(name, MAX_LISTED_ATTACHMENT_NAME_LENGTH))
    .filter((name) => name !== '')
    .slice(0, MAX_LISTED_ATTACHMENTS)
}
