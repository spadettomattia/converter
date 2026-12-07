import type { DriveShareRole } from '@shared/ipc'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import { SHARE_ROLE_OPTIONS } from '@renderer/lib/drive-sharing'

type ShareRoleSelectProps = {
  label: string
  value: DriveShareRole
  disabled?: boolean
  className?: string
  options?: ReadonlyArray<{ value: DriveShareRole; label: string }>
  testId?: string
  onValueChange: (role: DriveShareRole) => void
}

export function ShareRoleSelect({
  label,
  value,
  disabled,
  className,
  options = SHARE_ROLE_OPTIONS,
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
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
