import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

export { default as Button } from './Button.vue'

export const buttonVariants = cva('ui-button focus-ring', {
  defaultVariants: {
    size: 'default',
    variant: 'default',
  },
  variants: {
    size: {
      default: 'ui-button--default',
      icon: 'ui-button--icon',
      sm: 'ui-button--sm',
    },
    variant: {
      danger: 'ui-button--danger',
      default: 'ui-button--primary',
      ghost: 'ui-button--ghost',
      outline: 'ui-button--outline',
      warning: 'ui-button--warning',
    },
  },
})

export type ButtonVariants = VariantProps<typeof buttonVariants>
