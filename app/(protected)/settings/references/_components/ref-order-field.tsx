import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Icons } from '@/components/icons'

type RefOrderFieldProps = { sortOrder?: number | null }

//* shown, never edited, the Reorder dialog on the list sets it
export default function RefOrderField({ sortOrder }: RefOrderFieldProps) {
  const isCreate = sortOrder === undefined || sortOrder === null

  return (
    <Field>
      <FieldLabel htmlFor='ref-order' isDisabled>
        Order
      </FieldLabel>

      <InputGroup data-disabled>
        <InputGroupAddon align='inline-start'>
          <Icons.listOrdered className='text-muted-foreground' />
        </InputGroupAddon>
        <InputGroupInput id='ref-order' value={isCreate ? '' : sortOrder} placeholder='Goes last' readOnly disabled />
      </InputGroup>

      <FieldDescription>Change it with Reorder on the list</FieldDescription>
    </Field>
  )
}
