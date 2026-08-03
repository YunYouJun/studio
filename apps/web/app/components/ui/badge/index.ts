import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

export { default as Badge } from './Badge.vue'

export const badgeVariants = cva('ui-badge', {
  defaultVariants: {
    variant: 'default',
  },
  variants: {
    variant: {
      default: 'ui-badge--default',
      muted: 'ui-badge--muted',
      signal: 'ui-badge--signal',
      success: 'ui-badge--success',
      warning: 'ui-badge--warning',
    },
  },
})

export type BadgeVariants = VariantProps<typeof badgeVariants>
