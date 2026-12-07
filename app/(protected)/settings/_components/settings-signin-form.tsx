'use client'

import { FormProvider, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import { SigninSettingForm, signinSettingFormSchema } from '@/schema/setting'
import { SETTING_KEYS, SETTING_MAX_SIGNIN_KEY_POINTS, SETTING_MAX_SIGNIN_OFFICES } from '@/constants/setting'
import { FieldGroup } from '@/components/ui/field'
import { Row } from '@/components/row'
import { Column } from '@/components/column'
import InputField from '@/components/forms/input-field'
import TextareaField from '@/components/forms/textarea-field'
import SettingsSectionHeader from './settings-section-header'
import SettingsSubsection from './settings-subsection'
import SettingsLabelList from './settings-label-list'
import { useSettingForm } from './use-setting-form'

type SettingsSigninFormProps = { value: SigninSettingForm; canEdit: boolean }

export default function SettingsSigninForm({ value, canEdit }: SettingsSigninFormProps) {
  const form = useForm({ mode: 'onChange', values: value, resolver: zodResolver(signinSettingFormSchema) })
  const { handleSubmit, isSaving } = useSettingForm(SETTING_KEYS.SIGNIN, form)

  const isDisabled = !canEdit

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)}>
        <SettingsSectionHeader title='Sign-in Page' description='Text shown on the sign-in page' canEdit={canEdit} isSaving={isSaving} />

        <FieldGroup>
          <Row gap={5}>
            <Column md={6}>
              <InputField
                control={form.control}
                name='eyebrow'
                label='Top Label'
                description='Small text above the title'
                extendedProps={{ inputProps: { disabled: isDisabled } }}
              />
            </Column>

            <Column md={6}>
              <InputField
                control={form.control}
                name='tagLine'
                label='Tagline'
                description='Bottom right of the panel'
                extendedProps={{ inputProps: { disabled: isDisabled } }}
              />
            </Column>

            <Column md={6}>
              <InputField
                control={form.control}
                name='title'
                label='Title'
                description='First line of the heading'
                isRequired
                extendedProps={{ inputProps: { disabled: isDisabled } }}
              />
            </Column>

            <Column md={6}>
              <InputField
                control={form.control}
                name='titleHighlight'
                label='Title Highlight'
                description='Second line of the heading, in the accent color'
                extendedProps={{ inputProps: { disabled: isDisabled } }}
              />
            </Column>

            <Column>
              <TextareaField
                control={form.control}
                name='description'
                label='Description'
                description='Paragraph under the heading'
                extendedProps={{ textareaProps: { disabled: isDisabled } }}
              />
            </Column>

            <SettingsSubsection
              title='Key Points'
              description={`Pills under the description, drag to reorder, up to ${SETTING_MAX_SIGNIN_KEY_POINTS}`}
            />

            <Column md={6}>
              <SettingsLabelList
                name='keyPoints'
                itemLabel='Key Point'
                max={SETTING_MAX_SIGNIN_KEY_POINTS}
                emptyText='No key points. The pills are hidden.'
                isDisabled={isDisabled}
              />
            </Column>

            <SettingsSubsection
              title='Offices'
              description={`Locations at the bottom of the panel, drag to reorder, up to ${SETTING_MAX_SIGNIN_OFFICES}`}
            />

            <Column md={6}>
              <SettingsLabelList
                name='offices'
                itemLabel='Office'
                max={SETTING_MAX_SIGNIN_OFFICES}
                emptyText='No offices. The list is hidden.'
                isDisabled={isDisabled}
              />
            </Column>
          </Row>
        </FieldGroup>
      </form>
    </FormProvider>
  )
}
