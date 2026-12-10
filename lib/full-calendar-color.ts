import { badgeVariants } from '@/components/ui/badge'
import { toBadgeVariant } from '@/lib/color'
import { cn } from '@/lib/utils'

//! badgeVariants carries the badge's own layout (h-5, rounded-4xl, px-2), each helper resets it to the calendar's
//! flex replaces its inline-flex, an inline box sits on a baseline and a multi day bar would step between segments

//! a deleted event drops its type color, grey plus strikethrough reads as gone before you read a word
const DELETED_EVENT_CLASS = 'line-through decoration-destructive decoration-2 opacity-60'

//* null falls back to the secondary variant, so a deleted event drains to grey
function resolveVariant(color?: string | null, isDeleted?: boolean) {
  return toBadgeVariant(isDeleted ? null : color)
}

//* month view badge
export function getEventBadgeClassName(color?: string | null, className?: string, isDeleted?: boolean) {
  return cn(
    badgeVariants({ variant: resolveVariant(color, isDeleted) }),
    'flex h-6.5 w-full justify-between gap-1.5 truncate rounded-md px-2 text-xs',
    isDeleted && DELETED_EVENT_CLASS,
    className
  )
}

//* week and day view block
export function getEventBlockClassName(color?: string | null, className?: string, isDeleted?: boolean) {
  return cn(
    badgeVariants({ variant: resolveVariant(color, isDeleted) }),
    'flex h-auto w-full flex-col items-start justify-start gap-0.5 truncate rounded-md px-2 py-1.5 text-xs',
    isDeleted && DELETED_EVENT_CLASS,
    className
  )
}

//* the dot shown when the badge variant is `dot`
export function getEventBulletClassName(color?: string | null, className?: string, isDeleted?: boolean) {
  return cn(
    badgeVariants({ variant: resolveVariant(color, isDeleted) }),
    'size-2 shrink-0 gap-0 rounded-full border-0 px-0 py-0',
    isDeleted && 'opacity-60',
    className
  )
}

//* agenda row and the month day cell
export function getEventCellClassName(color?: string | null, className?: string, isDeleted?: boolean) {
  return cn(
    badgeVariants({ variant: resolveVariant(color, isDeleted) }),
    'flex h-auto w-full justify-start rounded-md px-2 py-1 text-xs',
    isDeleted && DELETED_EVENT_CLASS,
    className
  )
}
