import EmptyState from '@/components/empty-state'
import { Icons } from '@/components/icons'

type ReportErrorProps = {
  title: string
  message: string
  action?: React.ReactNode
  className?: string
}

//* shown in place of the viewer, so a bad report never leaves a blank or broken frame
export default function ReportError({ title, message, action, className }: ReportErrorProps) {
  return (
    <EmptyState className={className} title={title} description={message} icon={<Icons.triangleAlert className='text-destructive' />}>
      {action}
    </EmptyState>
  )
}
