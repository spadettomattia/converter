import { Icon } from '@renderer/components/ui/icon'
import { SearchField } from '@renderer/components/ui/search-field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import type { EmlFolderListing } from '@shared/ipc'

type SourceValue = 'mailbox' | 'downloads' | 'custom' | 'choose'

type EmailSourcesProps = {
  listing: EmlFolderListing | null
  mailboxActive: boolean
  mailboxFirst: boolean
  mailboxAddress: string | null
  mailboxDisabled: boolean
  query: string
  onQueryChange: (query: string) => void
  onMailbox: () => void
  onDownloads: () => void
  onShowFolder: () => void
  onChooseFolder: () => void
}

type SourceOption = {
  value: SourceValue
  icon: string
  label: string
  detail?: string
  disabled?: boolean
}

function currentSource(mailboxActive: boolean, listing: EmlFolderListing | null): SourceValue {
  if (mailboxActive) return 'mailbox'
  return listing && !listing.isDownloads ? 'custom' : 'downloads'
}

export function EmailSources({
  listing,
  mailboxActive,
  mailboxFirst,
  mailboxAddress,
  mailboxDisabled,
  query,
  onQueryChange,
  onMailbox,
  onDownloads,
  onShowFolder,
  onChooseFolder
}: EmailSourcesProps): React.JSX.Element {
  const mailboxOption: SourceOption = {
    value: 'mailbox',
    icon: 'mail',
    label: 'Casella email',
    detail: mailboxAddress ?? undefined,
    disabled: mailboxDisabled
  }
  const downloadsOption: SourceOption = {
    value: 'downloads',
    icon: 'download',
    label: 'Cartella Download'
  }
  const customOption: SourceOption | null =
    listing && !listing.isDownloads
      ? { value: 'custom', icon: 'folder', label: listing.folderLabel }
      : null
  const options = [
    ...(mailboxFirst ? [mailboxOption] : []),
    downloadsOption,
    ...(customOption ? [customOption] : []),
    ...(mailboxFirst ? [] : [mailboxOption])
  ]
  const value = currentSource(mailboxActive, listing)
  const selected = options.find((option) => option.value === value) ?? downloadsOption

  function handleChange(next: string): void {
    if (next === 'mailbox') onMailbox()
    else if (next === 'downloads') onDownloads()
    else if (next === 'custom') onShowFolder()
    else if (next === 'choose') onChooseFolder()
  }

  return (
    <div
      data-testid="email-toolbar"
      className="@container mb-3.5 flex flex-nowrap items-center gap-3"
    >
      <SearchField
        containerClassName="min-w-48 flex-1"
        aria-label="Cerca per oggetto o mittente"
        placeholder="Cerca per oggetto o mittente"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
      />
      <div className="flex shrink-0 items-center gap-2">
        <span className="text-xs font-medium text-on-surface-variant @max-2xl:hidden">Mostra</span>
        <Select value={value} onValueChange={handleChange}>
          <SelectTrigger
            aria-label="Origine delle email"
            data-testid="email-source-select"
            className="h-10 w-[220px] @max-2xl:w-auto @max-2xl:max-w-32"
          >
            <SelectValue>
              <span className="flex min-w-0 items-center gap-2">
                <Icon name={selected.icon} size={20} className="text-on-surface-variant" />
                <span className="truncate @max-2xl:sr-only">{selected.label}</span>
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent className="min-w-64">
            {options.map((option) => (
              <SelectItem
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                data-testid={`source-option-${option.value}`}
              >
                <span className="flex items-center gap-3">
                  <Icon name={option.icon} size={20} className="text-on-surface-variant" />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate">{option.label}</span>
                    {option.detail && (
                      <span className="truncate text-xs text-on-surface-variant">
                        {option.detail}
                      </span>
                    )}
                  </span>
                </span>
              </SelectItem>
            ))}
            <SelectSeparator />
            <SelectItem value="choose" data-testid="source-option-choose">
              <span className="flex items-center gap-3">
                <Icon name="folder_open" size={20} className="text-on-surface-variant" />
                <span>Scegli un&apos;altra cartella…</span>
              </span>
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}
