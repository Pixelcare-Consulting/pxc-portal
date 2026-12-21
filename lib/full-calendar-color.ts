import { badgeVariants } from '@/components/ui/badge'
import { toBadgeVariant } from '@/lib/color'
import { cn } from '@/lib/utils'

//! badgeVariants carries the badge's own layout (h-5, rounded-4xl, px-2), each helper resets it to the calendar's
//! flex replaces its inline-flex, an inline box sits on a baseline and a multi day bar would step between segments

//! a 40% card overlay instead of opacity-60, a see-through badge inside the fading wrapper paints wrong colors on some GPUs
const FADED_EVENT_CLASS = 'relative after:pointer-events-none after:absolute after:inset-0 after:bg-card/40'

//! a deleted event drops its type color, grey plus strikethrough reads as gone before you read a word
const DELETED_EVENT_CLASS = cn('line-through decoration-destructive decoration-2', FADED_EVENT_CLASS)

//* a cancelled event keeps its type color, only faded and struck through
export const CANCELLED_EVENT_CLASS = cn('line-through decoration-2', FADED_EVENT_CLASS)

//* null falls back to the secondary variant, so a deleted event drains to grey
function resolveVariant(color?: string | null, isDeleted?: boolean) {
  return toBadgeVariant(isDeleted ? null : color)
}

//* month view badge
export function getEventBadgeClassName(color?: string | null, className?: string, isDeleted?: boolean, isCancelled?: boolean) {
  return cn(
    badgeVariants({ variant: resolveVariant(color, isDeleted) }),
    'flex h-6.5 w-full justify-between gap-1.5 truncate rounded-md px-2 text-xs',
    isCancelled && CANCELLED_EVENT_CLASS,
    isDeleted && DELETED_EVENT_CLASS,
    className
  )
}

//* week and day view block
export function getEventBlockClassName(color?: string | null, className?: string, isDeleted?: boolean, isCancelled?: boolean) {
  return cn(
    badgeVariants({ variant: resolveVariant(color, isDeleted) }),
    'flex h-auto w-full flex-col items-start justify-start gap-0.5 truncate rounded-md px-2 py-1.5 text-xs',
    isCancelled && CANCELLED_EVENT_CLASS,
    isDeleted && DELETED_EVENT_CLASS,
    className
  )
}

//* the dot shown when the badge variant is `dot`
export function getEventBulletClassName(color?: string | null, className?: string, isDeleted?: boolean, isCancelled?: boolean) {
  return cn(
    badgeVariants({ variant: resolveVariant(color, isDeleted) }),
    'size-2 shrink-0 gap-0 rounded-full border-0 px-0 py-0',
    (isDeleted || isCancelled) && 'opacity-60',
    className
  )
}

//* agenda row and the month day cell
export function getEventCellClassName(color?: string | null, className?: string, isDeleted?: boolean, isCancelled?: boolean) {
  return cn(
    badgeVariants({ variant: resolveVariant(color, isDeleted) }),
    'flex h-auto w-full justify-start rounded-md px-2 py-1 text-xs',
    isCancelled && CANCELLED_EVENT_CLASS,
    isDeleted && DELETED_EVENT_CLASS,
    className
  )
}
