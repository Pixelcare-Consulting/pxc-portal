'use client'

import { useState } from 'react'
import { createId } from '@paralleldrive/cuid2'
import { Control, Controller, FieldPath, FieldValues } from 'react-hook-form'

import { Field, FieldLabel, FieldDescription, FieldError } from '../ui/field'
import { FormExtendedProps } from '@/types/common'
import { RichTextEditor, type RichTextUploadProps } from '@/components/editor/rich-text-editor'
import { RICH_TEXT_DRAFT_PREFIX, type RichTextMode } from '@/constants/rich-text'

type ExtendedProps = FormExtendedProps & {
  editorProps?: { isDisabled?: boolean; className?: string }
}

type RichTextEditorFieldProps<TFieldValues extends FieldValues = FieldValues, TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>> = {
  control: Control<TFieldValues>
  name: TName
  label?: string
  placeholder?: string
  description?: string
  isRequired?: boolean
  isHideLabel?: boolean
  mode?: RichTextMode
  //* leave out on create, a draft id is made until the record saves
  referenceId?: string
  //* true while an upload is still running
  onUploadingChange?: (isUploading: boolean) => void
  extendedProps?: ExtendedProps
} & RichTextUploadProps

export default function RichTextEditorField<T extends FieldValues>({
  control,
  name,
  label,
  placeholder,
  description,
  isRequired,
  isHideLabel,
  mode,
  referenceId,
  onUploadingChange,
  extendedProps,
  ...uploadProps
}: RichTextEditorFieldProps<T>) {
  //* made once, so every upload of this form shares the draft
  const [draftId] = useState(() => `${RICH_TEXT_DRAFT_PREFIX}${createId()}`)

  const isDisabled = extendedProps?.editorProps?.isDisabled

  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field {...extendedProps?.fieldProps} data-disabled={isDisabled} data-invalid={fieldState.invalid}>
          {!isHideLabel && label && (
            <FieldLabel {...extendedProps?.fieldLabelProps} isRequired={isRequired} isDisabled={isDisabled} htmlFor={field.name}>
              {label}
            </FieldLabel>
          )}

          <RichTextEditor
            {...(uploadProps as RichTextUploadProps)}
            id={field.name}
            value={field.value ?? null}
            onChange={field.onChange}
            mode={mode}
            placeholder={placeholder}
            isDisabled={isDisabled}
            referenceId={referenceId ?? draftId}
            className={extendedProps?.editorProps?.className}
            onUploadingChange={onUploadingChange}
            aria-invalid={fieldState.invalid}
          />

          {description && <FieldDescription {...extendedProps?.fieldDescriptionProps}>{description}</FieldDescription>}
          {fieldState.invalid && <FieldError {...extendedProps?.fieldErrorProps} errors={[fieldState.error]} />}
        </Field>
      )}
    />
  )
}
