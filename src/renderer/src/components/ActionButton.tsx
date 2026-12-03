import { Loader2 } from 'lucide-react'

import { Button } from '@renderer/components/ui/button'

type ActionButtonProps = {
  testId: string
  icon: React.ReactNode
  label: string
  pendingLabel: string
  isPending: boolean
  disabled: boolean
  primary?: boolean
  onClick: () => void
}

export function ActionButton({
  testId,
  icon,
  label,
  pendingLabel,
  isPending,
  disabled,
  primary = false,
  onClick
}: ActionButtonProps): React.JSX.Element {
  return (
    <Button
      variant={primary ? 'default' : 'outline'}
      className="w-full justify-start"
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
    >
      {isPending ? <Loader2 className="animate-spin" aria-hidden /> : icon}
      {isPending ? pendingLabel : label}
    </Button>
  )
}
