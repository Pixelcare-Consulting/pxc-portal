import Link from 'next/link'

import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Icons } from '@/components/icons'

type ReferenceCardProps = {
  title: string
  description?: string
  url: string
  count?: number
  isLoading?: boolean
}

export function ReferenceCard({ title, description, count = 0, isLoading = false, url }: ReferenceCardProps) {
  //* Derives a 2-letter tile label from the title.
  const getInitials = (title: string) => {
    const words = title.trim().split(/\s+/).filter(Boolean)
    if (words.length === 0) return ''
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
    return (words[0][0] + words[1][0]).toUpperCase()
  }

  return (
    <Link href={url} className='block h-full no-underline'>
      <Card className='group hover:border-primary hover:ring-primary flex h-full cursor-pointer flex-col gap-4 border-1 p-5 shadow-sm ring-0 transition-all hover:ring-1'>
        <div className='flex items-start justify-between gap-3'>
          <div
            className='group-hover:bg-primary group-hover:text-primary-foreground bg-muted flex h-10 w-10 items-center justify-center rounded-lg text-xs font-semibold transition-all'
            aria-hidden='true'
          >
            {getInitials(title)}
          </div>

          {isLoading ? (
            <Skeleton className='h-5 w-14 rounded-full' />
          ) : (
            <Badge variant='default'>
              {count} {count === 1 ? 'item' : 'items'}
            </Badge>
          )}
        </div>

        <div>
          <h3 className='group-hover:text-primary text-base leading-none font-semibold transition-all'>{title}</h3>
        </div>

        <div className='mt-auto flex items-center justify-between gap-3'>
          <p className='text-muted-foreground text-sm'>{description}</p>
          <Icons.arrowRight className='text-muted-foreground h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5' />
        </div>
      </Card>
    </Link>
  )
}
