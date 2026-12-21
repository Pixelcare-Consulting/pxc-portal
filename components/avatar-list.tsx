import { Avatar, AvatarFallback, AvatarGroup, AvatarGroupCount, AvatarImage } from '@/components/ui/avatar'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { ACTIVITY_AVATAR_MAX } from '@/constants/activity'
import { cn } from '@/lib/utils'

type AvatarListUser = { code: number; name: string; image?: string | null }

type AvatarListProps = {
  users: AvatarListUser[]
  max?: number
  size?: 'sm' | 'md'
  className?: string
}

//* first letter of the first and last word
function toInitials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ''

  const first = words[0][0]
  const last = words.length > 1 ? words[words.length - 1][0] : ''

  return `${first}${last}`.toUpperCase()
}

//* 'Ken Tan' -> 'Ken T.'
function toShortName(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length < 2) return name

  return `${words[0]} ${words[words.length - 1][0].toUpperCase()}.`
}

export function AvatarList({ users, max = ACTIVITY_AVATAR_MAX, size = 'sm', className }: AvatarListProps) {
  if (users.length === 0) return null

  const shown = users.slice(0, max)
  const rest = users.slice(max)
  const avatarSize = size === 'sm' ? 'sm' : 'default'

  return (
    //! the tooltip trigger renames each avatar's data-slot, so the group's own ring misses them, ring every child here
    <AvatarGroup className={cn('*:ring-background shrink-0 *:ring-2', className)}>
      {shown.map((user) => (
        <TooltipWrapper key={user.code} label={user.name}>
          <Avatar size={avatarSize}>
            <AvatarImage className='object-cover object-center' src={user.image ?? ''} alt={user.name} />
            <AvatarFallback className='text-primary bg-[color-mix(in_oklch,var(--primary)_15%,var(--background))] font-medium'>
              {toInitials(user.name)}
            </AvatarFallback>
          </Avatar>
        </TooltipWrapper>
      ))}

      {rest.length > 0 && (
        <TooltipWrapper label={rest.map((user) => toShortName(user.name)).join(', ')}>
          <AvatarGroupCount className={cn(size === 'sm' && 'size-6 text-xs')}>+{rest.length}</AvatarGroupCount>
        </TooltipWrapper>
      )}
    </AvatarGroup>
  )
}
