'use client'

import { FormProvider, useController, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import { ThemeSettingForm, themeSettingFormSchema } from '@/schema/setting'
import { SETTING_KEYS } from '@/constants/setting'
import { getThemePresetColors, THEME_PRESETS } from '@/constants/theme-presets'
import { isThemeReadable } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Icons } from '@/components/icons'
import { Row } from '@/components/row'
import { Column } from '@/components/column'
import SettingsSectionHeader from './settings-section-header'
import SettingsSubsection from './settings-subsection'
import SettingsThemePreview from './settings-theme-preview'
import { useSettingForm } from './use-setting-form'

type SettingsThemeFormProps = { value: ThemeSettingForm; canEdit: boolean }

//* only presets that keep every text readable are offered
const THEME_OPTIONS = Object.entries(THEME_PRESETS)
  .filter(([, preset]) => isThemeReadable(preset.colors))
  .map(([key, preset]) => ({ key, ...preset }))

export default function SettingsThemeForm({ value, canEdit }: SettingsThemeFormProps) {
  const form = useForm({ mode: 'onChange', values: value, resolver: zodResolver(themeSettingFormSchema) })

  const preset = useWatch({ control: form.control, name: 'preset' })

  const { field, fieldState } = useController({ control: form.control, name: 'preset' })
  const { handleSubmit, isSaving } = useSettingForm(SETTING_KEYS.THEME, form)

  const isDisabled = !canEdit

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)}>
        <SettingsSectionHeader
          title='Theme'
          description='Pick a theme, the sidebar, buttons, and sign-in page follow it'
          canEdit={canEdit}
          isSaving={isSaving}
        />

        <FieldGroup>
          <Row gap={5}>
            <Column>
              <Field data-disabled={isDisabled} data-invalid={fieldState.invalid}>
                <FieldLabel isRequired isDisabled={isDisabled}>
                  Theme
                </FieldLabel>

                <div role='radiogroup' aria-label='Theme' className='grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6'>
                  {THEME_OPTIONS.map((option) => {
                    const isSelected = option.key === field.value

                    return (
                      <button
                        key={option.key}
                        type='button'
                        role='radio'
                        aria-checked={isSelected}
                        disabled={isDisabled}
                        onClick={() => field.onChange(option.key)}
                        className={cn(
                          'flex items-center gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors',
                          'hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60',
                          isSelected && 'border-primary ring-primary/30 ring-2'
                        )}
                      >
                        <span className='size-4 shrink-0 rounded-full border' style={{ background: option.colors.primary }} />
                        <span className='flex-1 truncate font-medium'>{option.label}</span>
                        {isSelected && <Icons.check className='text-primary size-4 shrink-0' />}
                      </button>
                    )
                  })}
                </div>

                <FieldDescription>Text colors are picked for each theme so everything stays readable</FieldDescription>
                {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
              </Field>
            </Column>

            <SettingsSubsection title='Preview' description='How the app looks with this theme, applied after save' />

            <Column>
              <SettingsThemePreview colors={getThemePresetColors(preset)} />
            </Column>
          </Row>
        </FieldGroup>
      </form>
    </FormProvider>
  )
}
