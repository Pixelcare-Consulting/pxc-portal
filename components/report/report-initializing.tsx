import { PulseLoader } from 'react-spinners'

import { cn } from '@/lib/utils'

//* react-spinners reads the color as a string, so it goes through rgb() to follow the theme
const PRIMARY_COLOR = 'rgb(from var(--primary) r g b)'

export default function ReportInitializing({ className }: { className?: string }) {
  return (
    <div className={cn('flex h-full min-h-60 flex-1 flex-col items-center justify-center gap-2', className)}>
      <PulseLoader color={PRIMARY_COLOR} />
      <h2 className='text-primary mt-1 text-center text-lg font-semibold'>Loading report</h2>
      <p className='text-muted-foreground text-center text-sm'>Please wait while the report components load.</p>
    </div>
  )
}
