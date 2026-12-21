'use client'

import { useParams } from 'next/navigation'
import { useRouter } from 'nextjs-toploader/app'
import { toast } from 'sonner'
import { useAction } from 'next-safe-action/hooks'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { useMemo } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import pluralize from 'pluralize'

import { PageMetadata } from '@/types/common'
import Header from '@/components/header'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { FieldGroup } from '@/components/ui/field'
import { Row } from '@/components/row'
import { Column } from '@/components/column'
import ReadOnlyFieldHeader from '@/components/read-only-field-header'
import InputField from '@/components/forms/input-field'
import ContentWrapper from '@/components/content-wrapper'
import LoadingButton from '@/components/forms/button-field'
import SwitchField from '@/components/forms/switch-field'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { logger } from '@/lib/logger'
import { useSubmitIntent } from '@/hooks/use-submit-intent'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import CanView from '@/components/rbac/can-view'
import { getRefCommonByCode, upsertRefCommon } from '@/actions/references'
import { RefCommonKey } from '@/types/references'
import { type RefCommonForm, refCommonFormSchema } from '@/schema/references'
import { REF_CODE_SEPARATOR, REF_COMMON_MAPPING } from '@/constants/references'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { ColorPickerField } from '@/components/forms/color-picker-field'
import { BadgeColor } from '@/constants/color'
import { formatBadgeColorLabel } from '@/lib/color'
import { Badge } from '@/components/ui/badge'

type RefCommonFormProps = {
  pageMetaData: PageMetadata
  refCommonKey: RefCommonKey
  refCommon: Awaited<ReturnType<typeof getRefCommonByCode>>
}

export default function RefCommonForm({ pageMetaData, refCommonKey, refCommon }: RefCommonFormProps) {
  const router = useRouter()

  const { code } = useParams() as { code: string }

  const isCreate = code === 'add' || !refCommon
  const isSystem = refCommon?.isSystem

  const REF_COMMON_OBJ = REF_COMMON_MAPPING[refCommonKey]
  const SINGULAR_TITLE = pluralize.singular(REF_COMMON_OBJ.title).toLowerCase()

  const defaultValues = useMemo(
    () => ({
      code: '',
      name: '',
      description: '',
      color: '',
      sortOrder: 0,
      isActive: true,
      isDefault: false
    }),
    []
  )

  const values = useMemo(() => {
    if (refCommon) return refCommon

    if (isCreate) return defaultValues
  }, [isCreate, refCommon, defaultValues])

  const form = useForm({
    mode: 'onChange',
    values,
    resetOptions: { keepDirtyValues: true },
    resolver: zodResolver(refCommonFormSchema)
  })

  const color = useWatch({ control: form.control, name: 'color' })

  const upsertRefCommonAction = useAction(upsertRefCommon)

  const { intent, setIntent, consumeIntent } = useSubmitIntent()

  const handleSubmit = async (formValues: RefCommonForm) => {
    const submitIntent = consumeIntent()

    try {
      //* `originalCode` tells the action which row to update, the user is free to rename `code` itself
      const response = await upsertRefCommonAction.executeAsync({
        key: refCommonKey,
        originalCode: refCommon?.code ?? null,
        ...formValues
      })

      const result = response?.data

      if (result?.error) {
        if (result.paths) {
          result.paths.forEach(({ field, message }) => form.setError(field as keyof RefCommonForm, { type: 'custom', message }))
        }

        toast.error(result.message)
        return
      }

      toast.success(result?.message)

      if (result?.data && result?.data?.refCommon && 'code' in result?.data?.refCommon) {
        //* save and new stays on a blank form, editing hands off to the add page
        if (submitIntent === 'save-new') {
          if (isCreate) {
            router.refresh()
            //* overrides the form-level option so the fields clear
            form.reset(defaultValues, { keepDirtyValues: false })
          } else router.replace(`${REF_COMMON_OBJ.url}/add`)

          return
        }

        //* same url only when an edit kept its code
        const isSameUrl = !isCreate && result.data.refCommon.code === refCommon?.code

        //! one call only, a refresh right after replace cancels it
        //! a renamed code 404s on refresh, so a new url navigates
        //* replace, not push, so the old code stays out of history
        if (isSameUrl) router.refresh()
        else router.replace(isCreate ? REF_COMMON_OBJ.url : `${REF_COMMON_OBJ.url}/${result.data.refCommon.code}`)
      }
    } catch (err: any) {
      logger.error(err, '[REF_COMMON_FORM_HANDLE_SUBMIT_ERROR]:')
      toast.error('Something went wrong! Please try again later.')
    }
  }

  return (
    <FormProvider {...form}>
      <form className='flex h-full w-full flex-1 flex-col gap-5' onSubmit={form.handleSubmit(handleSubmit)}>
        <Header title={pageMetaData.title} description={pageMetaData.description}>
          <div className='ml-auto flex items-center gap-2'>
            <TooltipWrapper label='Back'>
              <Button type='button' variant='outline' onClick={() => router.push(REF_COMMON_OBJ.url)}>
                <Icons.arrowLeft /> Back
              </Button>
            </TooltipWrapper>

            <CanView subject={PERMISSIONS_CODES.REFERENCES} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
              <TooltipWrapper label='Save & New'>
                <LoadingButton
                  type='button'
                  variant='outline-primary'
                  isLoading={upsertRefCommonAction.isExecuting && intent === 'save-new'}
                  disabled={upsertRefCommonAction.isExecuting}
                  onClick={() => {
                    setIntent('save-new')
                    form.handleSubmit(handleSubmit)()
                  }}
                >
                  <Icons.plus /> Save & New
                </LoadingButton>
              </TooltipWrapper>
            </CanView>

            <TooltipWrapper label='Save'>
              <LoadingButton
                type='submit'
                variant='default'
                isLoading={upsertRefCommonAction.isExecuting && intent === 'save'}
                disabled={upsertRefCommonAction.isExecuting}
                onClick={() => setIntent('save')}
              >
                <Icons.save /> Save
              </LoadingButton>
            </TooltipWrapper>

            {refCommon && (
              <DropdownMenu>
                <TooltipWrapper label='More Options'>
                  <DropdownMenuTrigger asChild>
                    <Button variant='ghost' size='icon-lg'>
                      <Icons.ellipsisVertical />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipWrapper>

                <DropdownMenuContent className='w-auto min-w-20' align='end'>
                  <CanView subject={PERMISSIONS_CODES.REFERENCES} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
                    <DropdownMenuItem onClick={() => router.push(`${REF_COMMON_OBJ.url}/add`)}>
                      <Icons.plus /> Add
                    </DropdownMenuItem>
                  </CanView>

                  <CanView subject={PERMISSIONS_CODES.REFERENCES} action={PERMISSIONS_ALLOWED_ACTIONS.VIEW}>
                    <DropdownMenuItem onClick={() => router.push(`${REF_COMMON_OBJ.url}/${refCommon.code}/view`)}>
                      <Icons.eye /> View
                    </DropdownMenuItem>
                  </CanView>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </Header>

        <ContentWrapper>
          <ScrollArea className='m-1 flex-1' type='auto'>
            <FieldGroup className='p-4'>
              <Row gap={5}>
                <Column>
                  <ReadOnlyFieldHeader title={REF_COMMON_OBJ.title} description={`Enter the details of the ${SINGULAR_TITLE}`} />
                  <Separator className='mt-4' />
                </Column>

                <Column md={6} lg={3}>
                  <InputField
                    control={form.control}
                    name='code'
                    label='Code'
                    isRequired
                    description='Code must be unique for this reference type'
                    transform={(value) => value.toUpperCase().replace(/\s+/g, REF_CODE_SEPARATOR)}
                    extendedProps={{ inputProps: { disabled: isSystem } }}
                  />
                </Column>

                <Column md={6} lg={3}>
                  <InputField
                    control={form.control}
                    name='name'
                    label='Name'
                    isRequired
                    extendedProps={{ inputProps: { disabled: isSystem } }}
                  />
                </Column>

                <Column md={6}>
                  <InputField
                    control={form.control}
                    name='description'
                    label='Description'
                    extendedProps={{ inputProps: { disabled: isSystem } }}
                  />
                </Column>

                <Column md={6} lg={3}>
                  <InputField
                    control={form.control}
                    name='sortOrder'
                    label='Order'
                    isRequired
                    isWithAddon
                    description='Order must be greater 1'
                    extendedProps={{
                      inputGroupInputProps: {
                        type: 'number',
                        disabled: isSystem,
                        min: 0,
                        step: 1,
                        onKeyDown: (e) => {
                          if (['.', ',', 'e', 'E', '+', '-'].includes(e.key)) e.preventDefault()
                        }
                      },
                      inputGroupAddonProps: {
                        align: 'inline-start',
                        children: <Icons.listOrdered className='text-muted-foreground' />
                      }
                    }}
                  />
                </Column>

                <Column md={6} lg={3}>
                  <ColorPickerField
                    control={form.control}
                    name='color'
                    label='Color'
                    description='Color of badge when displayed'
                    colorFamilies={REF_COMMON_OBJ.colorFamilies}
                  />
                </Column>

                <Column md={6} lg={3} className='flex items-center justify-start'>
                  <div className='flex items-center gap-2'>
                    <span className='text-sm font-medium'>Preview:</span>

                    {color ? (
                      <Badge variant={color as BadgeColor}>{formatBadgeColorLabel(color)}</Badge>
                    ) : (
                      <span className='text-muted-foreground text-sm'>No color selected</span>
                    )}
                  </div>
                </Column>

                <Column>
                  <Separator className='mt-3 mb-4' />
                  <ReadOnlyFieldHeader title='Settings' description={`Configure the ${SINGULAR_TITLE}'s settings`} />
                </Column>

                <Column md={6} lg={3}>
                  <SwitchField
                    control={form.control}
                    name='isActive'
                    label='Active'
                    layout='choice-card'
                    description={`Is this ${SINGULAR_TITLE} active?`}
                    extendedProps={{ switchProps: { disabled: isCreate || isSystem } }}
                  />
                </Column>

                <Column md={6} lg={3}>
                  <SwitchField
                    control={form.control}
                    name='isDefault'
                    label='Default'
                    layout='choice-card'
                    description={`Is this ${SINGULAR_TITLE} default?. Only 1 default per reference type`}
                  />
                </Column>
              </Row>
            </FieldGroup>
          </ScrollArea>
        </ContentWrapper>
      </form>
    </FormProvider>
  )
}
