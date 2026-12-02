'use client'

import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import { SecuritySettingForm, securitySettingFormSchema } from '@/schema/setting'
import { SETTING_KEYS, SETTING_MAX_SIGNIN_ATTEMPTS, SETTING_MIN_SIGNIN_ATTEMPTS } from '@/constants/setting'
import { FieldGroup } from '@/components/ui/field'
import { Row } from '@/components/row'
import { Column } from '@/components/column'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/icons'
import InputField from '@/components/forms/input-field'
import ReadOnlyField from '@/components/read-only-field'
import SettingsSectionHeader from './settings-section-header'
import SettingsSubsection from './settings-subsection'
import { useSettingForm } from './use-setting-form'

type SettingsSecurityFormProps = { value: SecuritySettingForm; canEdit: boolean }

export default function SettingsSecurityForm({ value, canEdit }: SettingsSecurityFormProps) {
  const form = useForm({ mode: 'onChange', values: value, resolver: zodResolver(securitySettingFormSchema) })
  const { handleSubmit, isSaving } = useSettingForm(SETTING_KEYS.SECURITY, form)

  const [isPasswordShown, setIsPasswordShown] = useState(false)

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)}>
        <SettingsSectionHeader title='Security' description='Default password and sign-in lockout' canEdit={canEdit} isSaving={isSaving} />

        <FieldGroup>
          <Row gap={5}>
            <Column md={6}>
              {/* //! viewers get an empty value from the server, so there is nothing to show */}
              {canEdit ? (
                <div className='flex items-start gap-2'>
                  <div className='flex-1'>
                    <InputField
                      control={form.control}
                      name='defaultUserPassword'
                      label='Default User Password'
                      description='Prefilled on Add User, the new user must change it at first sign-in'
                      isRequired
                      extendedProps={{ inputProps: { type: isPasswordShown ? 'text' : 'password' } }}
                    />
                  </div>

                  <Button
                    type='button'
                    variant='ghost'
                    size='icon'
                    className='mt-6'
                    aria-label={isPasswordShown ? 'Hide password' : 'Show password'}
                    onClick={() => setIsPasswordShown((prev) => !prev)}
                  >
                    {isPasswordShown ? <Icons.eyeOff /> : <Icons.eye />}
                  </Button>
                </div>
              ) : (
                <ReadOnlyField title='Default User Password' value='Set' description='Only editors can see it' />
              )}
            </Column>

            <SettingsSubsection title='Sign-in' description='Account lockout after failed sign-ins' />

            <Column md={6}>
              <InputField
                control={form.control}
                name='signinMaxAttempts'
                label='Sign-in Attempts'
                description={`Failed sign-ins on the sign-in page before an account locks, from ${SETTING_MIN_SIGNIN_ATTEMPTS} to ${SETTING_MAX_SIGNIN_ATTEMPTS}`}
                isRequired
                extendedProps={{
                  inputProps: { type: 'number', min: SETTING_MIN_SIGNIN_ATTEMPTS, max: SETTING_MAX_SIGNIN_ATTEMPTS, disabled: !canEdit }
                }}
              />
            </Column>
          </Row>
        </FieldGroup>
      </form>
    </FormProvider>
  )
}
