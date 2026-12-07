import type { DriveShareRole } from '@shared/ipc'

import { Icon } from '@renderer/components/ui/icon'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import { ROLE_LABELS, SHARE_ROLE_OPTIONS } from '@renderer/lib/drive-sharing'

type ShareRoleSelectProps = {
  label: string
  value: DriveShareRole
  disabled?: boolean
  className?: string
  testId?: string
  onValueChange: (role: DriveShareRole) => void
}

export function ShareRoleSelect({
  label,
  value,
  disabled,
  className,
  testId,
  onValueChange
}: ShareRoleSelectProps): React.JSX.Element {
  return (
    <Select
      value={value}
      disabled={disabled}
      onValueChange={(next) => onValueChange(next as DriveShareRole)}
    >
      <SelectTrigger aria-label={label} className={className} data-testid={testId}>
        <SelectValue>{ROLE_LABELS[value]}</SelectValue>
      </SelectTrigger>
      <SelectContent className="w-[320px]">
        {SHARE_ROLE_OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value} className="py-2.5">
            <span className="flex items-start gap-3">
              <Icon name={option.icon} size={20} className="mt-0.5 text-on-surface-variant" />
              <span className="flex flex-col whitespace-normal">
                <span className="font-medium">{option.label}</span>
                <span className="text-xs text-on-surface-variant">{option.description}</span>
              </span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
