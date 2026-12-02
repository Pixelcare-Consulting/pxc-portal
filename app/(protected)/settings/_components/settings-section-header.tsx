import ReadOnlyFieldHeader from '@/components/read-only-field-header'
import LoadingButton from '@/components/forms/button-field'
import { Separator } from '@/components/ui/separator'
import { Icons } from '@/components/icons'

type SettingsSectionHeaderProps = {
  title: string
  description: string
  canEdit: boolean
  isSaving: boolean
  //* extra buttons before save, e.g. reset
  actions?: React.ReactNode
}

//* the save button submits the section's own form
//! sticky inside the card's scroll area, the negative margins cover the card's 32px padding so content scrolls under it
export default function SettingsSectionHeader({ title, description, canEdit, isSaving, actions }: SettingsSectionHeaderProps) {
  return (
    <div className='bg-card sticky top-0 z-10 -mx-8 -mt-8 mb-4 px-8 pt-8'>
      <ReadOnlyFieldHeader
        title={title}
        description={description}
        actions={
          canEdit && (
            <div className='flex items-center gap-2'>
              {actions}
              <LoadingButton type='submit' isLoading={isSaving}>
                <Icons.save /> Save
              </LoadingButton>
            </div>
          )
        }
      />
      <Separator className='mt-4' />
    </div>
  )
}
