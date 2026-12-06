import * as React from 'react'

import { Icon } from '@renderer/components/ui/icon'
import { cn } from '@renderer/lib/utils'

type SearchFieldProps = Omit<React.ComponentProps<'input'>, 'type'> & {
  containerClassName?: string
}

function SearchField({
  className,
  containerClassName,
  ...props
}: SearchFieldProps): React.JSX.Element {
  return (
    <div
      data-slot="search-field"
      className={cn(
        'flex h-12 items-center gap-3 rounded-full bg-surface-container-high px-[18px] text-on-surface-variant focus-within:ring-[3px] focus-within:ring-ring/40',
        containerClassName
      )}
    >
      <Icon name="search" size={24} />
      <input
        type="search"
        className={cn(
          'h-full min-w-0 flex-1 bg-transparent text-[15px] text-on-surface outline-none placeholder:text-on-surface-variant',
          className
        )}
        {...props}
      />
    </div>
  )
}

export { SearchField }
