import * as React from 'react'

import { cn } from '@renderer/lib/utils'

type TextFieldProps = Omit<React.ComponentProps<'input'>, 'placeholder'> & {
  label: string
  supportingText?: string
  error?: boolean
  containerClassName?: string
}

function TextField({
  label,
  supportingText,
  error = false,
  id,
  className,
  containerClassName,
  ...props
}: TextFieldProps): React.JSX.Element {
  const generatedId = React.useId()
  const inputId = id ?? generatedId
  const supportingId = `${inputId}-supporting`

  return (
    <div data-slot="text-field" className={cn('flex flex-col gap-1', containerClassName)}>
      <div className="relative">
        <input
          id={inputId}
          placeholder=" "
          aria-invalid={error || undefined}
          aria-describedby={supportingText ? supportingId : undefined}
          className={cn(
            'peer h-14 w-full rounded-[6px] border bg-transparent px-4 text-base text-on-surface outline-none transition-[border-color,box-shadow] disabled:cursor-not-allowed disabled:opacity-60',
            error
              ? 'border-error focus:border-error focus:shadow-[inset_0_0_0_1px_var(--error)]'
              : 'border-outline hover:border-on-surface focus:border-primary focus:shadow-[inset_0_0_0_1px_var(--primary)]',
            className
          )}
          {...props}
        />
        <label
          htmlFor={inputId}
          className={cn(
            'pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 bg-[var(--field-bg,var(--surface))] px-1 text-base transition-[top,font-size,color] peer-focus:top-0 peer-focus:text-xs peer-[:not(:placeholder-shown)]:top-0 peer-[:not(:placeholder-shown)]:text-xs',
            error ? 'text-error' : 'text-on-surface-variant peer-focus:text-primary'
          )}
        >
          {label}
        </label>
      </div>
      {supportingText && (
        <p
          id={supportingId}
          className={cn('px-4 text-xs', error ? 'text-error' : 'text-on-surface-variant')}
        >
          {supportingText}
        </p>
      )}
    </div>
  )
}

export { TextField }
