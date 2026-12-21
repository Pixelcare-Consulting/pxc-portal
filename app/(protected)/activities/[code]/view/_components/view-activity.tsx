'use client'

import { useRouter } from 'nextjs-toploader/app'

import Header from '@/components/header'
import ContentWrapper from '@/components/content-wrapper'
import { Icons } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import type { ActivityWithInclude } from '@/actions/activity'
import ActivityPane from '../../../_components/activity-pane'

type ViewActivityProps = { activity: ActivityWithInclude; currentUserCode: number | null }

export default function ViewActivity({ activity, currentUserCode }: ViewActivityProps) {
  const router = useRouter()

  return (
    <div className='flex h-full w-full flex-1 flex-col gap-5'>
      <Header title='Activities' description='A task or event and everything logged on it'>
        <div className='ml-auto flex items-center gap-2'>
          <TooltipWrapper label='Back'>
            <Button type='button' variant='outline' onClick={() => router.push('/activities')}>
              <Icons.arrowLeft /> Back
            </Button>
          </TooltipWrapper>
        </div>
      </Header>

      {/* //* the pane sizes off its own width, so it lays out like the tab */}
      <ContentWrapper className='@container min-h-0 w-full flex-1 flex-col'>
        <ActivityPane
          activity={activity}
          isLoading={false}
          currentUserCode={currentUserCode}
          isShowOpportunity
          onEdit={() => router.push(`/activities/${activity.code}`)}
          onBack={() => router.push('/activities')}
          onChanged={() => router.refresh()}
        />
      </ContentWrapper>
    </div>
  )
}
