'use client'

import { useFieldArray, useFormContext } from 'react-hook-form'
import { DragDropProvider } from '@dnd-kit/react'

import { SigninSettingForm } from '@/schema/setting'
import { FieldError } from '@/components/ui/field'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/icons'
import InputField from '@/components/forms/input-field'
import SettingsSortableRow from './settings-sortable-row'

type SettingsLabelListProps = {
  name: 'keyPoints' | 'offices'
  itemLabel: string
  max: number
  emptyText: string
  isDisabled: boolean
}

//* a sortable list of short labels, e.g. the sign-in key points
export default function SettingsLabelList({ name, itemLabel, max, emptyText, isDisabled }: SettingsLabelListProps) {
  const form = useFormContext<SigninSettingForm>()
  const items = useFieldArray({ control: form.control, name })

  const handleDragEnd = ({ operation, canceled }: any) => {
    const { source } = operation

    if (canceled || !source || source.initialIndex === source.index) return

    items.move(source.initialIndex, source.index)
  }

  const rootError = form.formState.errors[name]?.root

  return (
    <div className='flex flex-col gap-3'>
      <DragDropProvider onDragEnd={handleDragEnd}>
        <div className='flex flex-col gap-2'>
          {items.fields.map((item, index) => (
            <SettingsSortableRow
              key={item.id}
              id={item.id}
              index={index}
              group={name}
              isDisabled={isDisabled}
              onRemove={() => items.remove(index)}
            >
              <InputField
                control={form.control}
                name={`${name}.${index}.label`}
                extendedProps={{ inputProps: { disabled: isDisabled, placeholder: `${itemLabel} ${index + 1}` } }}
              />
            </SettingsSortableRow>
          ))}
        </div>
      </DragDropProvider>

      {items.fields.length === 0 && <p className='text-muted-foreground text-sm'>{emptyText}</p>}

      {rootError && <FieldError errors={[rootError]} />}

      {!isDisabled && (
        //* stays visible at the limit, disabled, so the cap is clear
        <Button
          type='button'
          variant='outline-primary'
          size='sm'
          className='w-fit'
          disabled={items.fields.length >= max}
          onClick={() => items.append({ label: '' })}
        >
          <Icons.plus /> Add {itemLabel}
        </Button>
      )}
    </div>
  )
}
