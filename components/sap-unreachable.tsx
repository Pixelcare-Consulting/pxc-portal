'use client'

import { useTransition } from 'react'
import { useRouter } from 'nextjs-toploader/app'

import EmptyState from '@/components/empty-state'
import LoadingButton from '@/components/forms/button-field'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/icons'

type SapUnreachableProps = { backUrl: string }

//* shown when sap did not answer in time, a refresh retries the same page
export default function SapUnreachable({ backUrl }: SapUnreachableProps) {
  const router = useRouter()

  //* stays pending until the refresh finishes
  const [isRetrying, startRetry] = useTransition()

  const handleRetry = () => startRetry(() => router.refresh())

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
        <LoadingButton type='button' isLoading={isRetrying} loadingText='Retrying' onClick={handleRetry}>
          <Icons.refresh /> Try Again
        </LoadingButton>
      </div>
    </EmptyState>
  )
}
