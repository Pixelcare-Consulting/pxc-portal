import { Column } from '@/components/column'
import ReadOnlyFieldHeader from '@/components/read-only-field-header'
import { Separator } from '@/components/ui/separator'

type SettingsSubsectionProps = { title: string; description: string }

//* same group break the page forms use, a separator then a header
export default function SettingsSubsection({ title, description }: SettingsSubsectionProps) {
  return (
    <Column>
      <Separator className='mt-3 mb-4' />
      <ReadOnlyFieldHeader title={title} description={description} />
    </Column>
  )
}
