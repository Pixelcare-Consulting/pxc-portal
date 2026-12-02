'use client'

import { FormProvider, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import { AppSettingForm, appSettingFormSchema } from '@/schema/setting'
import { SETTING_KEYS } from '@/constants/setting'
import { FieldGroup } from '@/components/ui/field'
import { Row } from '@/components/row'
import { Column } from '@/components/column'
import InputField from '@/components/forms/input-field'
import TextareaField from '@/components/forms/textarea-field'
import SettingImageField from '@/components/forms/setting-image-field'
import { SettingImagesContext } from '@/contexts/setting-images'
import SettingsSectionHeader from './settings-section-header'
import SettingsSubsection from './settings-subsection'
import { useSettingForm } from './use-setting-form'

type SettingsAppFormProps = { value: AppSettingForm; canEdit: boolean }

export default function SettingsAppForm({ value, canEdit }: SettingsAppFormProps) {
  const form = useForm({ mode: 'onChange', values: value, resolver: zodResolver(appSettingFormSchema) })
  const { handleSubmit, isSaving, settingImages } = useSettingForm(SETTING_KEYS.APP, form)

  const isDisabled = !canEdit

  return (
    <FormProvider {...form}>
      <SettingImagesContext.Provider value={settingImages}>
        <form onSubmit={form.handleSubmit(handleSubmit)}>
          <SettingsSectionHeader title='General' description='App name, company, logo, and mark' canEdit={canEdit} isSaving={isSaving} />

          <FieldGroup>
            <Row gap={5}>
              <Column md={6}>
                <InputField
                  control={form.control}
                  name='name'
                  label='Name'
                  description='Short name, shown in the sidebar and the sign-in footer'
                  isRequired
                  extendedProps={{ inputProps: { disabled: isDisabled } }}
                />
              </Column>

              <Column md={6}>
                <InputField
                  control={form.control}
                  name='fullName'
                  label='Full Name'
                  description='Shown in the browser tab'
                  isRequired
                  extendedProps={{ inputProps: { disabled: isDisabled } }}
                />
              </Column>

              <Column md={6}>
                <InputField
                  control={form.control}
                  name='company'
                  label='Company'
                  description='Shown in the sign-in footer'
                  isRequired
                  extendedProps={{ inputProps: { disabled: isDisabled } }}
                />
              </Column>

              <Column md={6}>
                <InputField
                  control={form.control}
                  name='sidebarSubtitle'
                  label='Sidebar Subtitle'
                  description='Short company name under the app name in the sidebar'
                  isRequired
                  extendedProps={{ inputProps: { disabled: isDisabled } }}
                />
              </Column>

              <Column>
                <TextareaField
                  control={form.control}
                  name='description'
                  label='Description'
                  description='Page description that browsers and search engines read'
                  extendedProps={{ textareaProps: { disabled: isDisabled } }}
                />
              </Column>

              <SettingsSubsection
                title='Logo and Mark'
                description='The full logo for the sign-in pages, the mark for the sidebar and browser tab'
              />

              <Column md={6}>
                <SettingImageField<AppSettingForm>
                  name='logoId'
                  label='Logo'
                  hint='Wide logo for the sign-in page, PNG with a clear background.'
                  description='Shown on the sign-in and company pages, the app name shows when empty'
                  isDisabled={isDisabled}
                />
              </Column>

              <Column md={6}>
                <SettingImageField<AppSettingForm>
                  name='markId'
                  label='Mark'
                  hint='Square mark for the sidebar and browser tab, around 512 × 512 px.'
                  description='Shown in the sidebar and browser tab, the sidebar shows text only when empty'
                  isDisabled={isDisabled}
                />
              </Column>
            </Row>
          </FieldGroup>
        </form>
      </SettingImagesContext.Provider>
    </FormProvider>
  )
}
