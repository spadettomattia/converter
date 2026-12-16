import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from '@radix-ui/react-slot'
import * as React from 'react'

import { cn } from '@renderer/lib/utils'

const DISABLED_CONTAINER =
  'disabled:bg-on-surface/12 disabled:text-on-surface/38 disabled:shadow-none'
const DISABLED_PLAIN = 'disabled:text-on-surface/38 disabled:shadow-none'

const buttonVariants = cva(
  "state-layer inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap transition-[background-color,border-color,box-shadow,color] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        filled: `bg-primary text-on-primary shadow-[0_1px_2px_rgb(0_0_0/0.2)] ${DISABLED_CONTAINER}`,
        tonal: `bg-secondary-container text-on-secondary-container ${DISABLED_CONTAINER}`,
        tertiary: `bg-tertiary-container text-on-tertiary-container ${DISABLED_CONTAINER}`,
        outlined: `border border-outline bg-transparent text-primary ${DISABLED_PLAIN} disabled:border-on-surface/12`,
        text: `bg-transparent text-primary ${DISABLED_PLAIN}`,
        elevated: `bg-surface-container-low text-primary shadow-[0_1px_3px_rgb(0_0_0/0.25)] ${DISABLED_CONTAINER}`,
        default: `bg-primary text-on-primary shadow-[0_1px_2px_rgb(0_0_0/0.2)] ${DISABLED_CONTAINER}`,
        destructive: `bg-error-container text-on-error-container ${DISABLED_CONTAINER}`,
        outline: `border border-outline bg-transparent text-primary ${DISABLED_PLAIN} disabled:border-on-surface/12`,
        secondary: `bg-secondary-container text-on-secondary-container ${DISABLED_CONTAINER}`,
        ghost: `bg-transparent text-on-surface-variant ${DISABLED_PLAIN}`,
        link: `bg-transparent text-primary underline-offset-4 hover:underline ${DISABLED_PLAIN}`
      },
      size: {
        sm: 'h-8 px-4 text-sm',
        md: 'h-10 px-6 text-sm',
        default: 'h-10 px-6 text-sm',
        lg: 'h-12 px-6 text-[15px]',
        xl: 'h-14 px-7 text-base',
        icon: 'size-10 p-0 text-sm'
      }
    },
    defaultVariants: {
      variant: 'filled',
      size: 'md'
    }
  }
)

type ButtonProps = React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ButtonProps): React.JSX.Element {
  const Comp = asChild ? Slot : 'button'

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
