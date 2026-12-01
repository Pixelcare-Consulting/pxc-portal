'use client'

import { useRouter } from 'next/navigation'

import EmptyState from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/icons'

type SapUnreachableProps = { backUrl: string }

//* shown when sap did not answer in time, a refresh retries the same page
export default function SapUnreachable({ backUrl }: SapUnreachableProps) {
  const router = useRouter()

  return (
    <EmptyState
      title='SAP is not responding'
      description='The SAP Service Layer did not answer in time. Please try again in a moment.'
      icon={<Icons.triangleAlert />}
    >
      <div className='flex gap-2'>
        <Button type='button' variant='outline' onClick={() => router.push(backUrl)}>
          <Icons.arrowLeft /> Back
        </Button>
        <Button type='button' onClick={() => router.refresh()}>
          <Icons.refresh /> Try Again
        </Button>
      </div>
    </EmptyState>
  )
}
