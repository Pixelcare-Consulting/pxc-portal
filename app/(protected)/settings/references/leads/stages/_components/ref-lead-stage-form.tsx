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
import { getRefLeadStageByCode, upsertRefLeadStage } from '@/actions/reference-lead-stage'
import { type RefLeadStageForm, refLeadStageFormSchema } from '@/schema/reference-lead-stage'
import { REF_CODE_SEPARATOR, REF_UNCOMMON_MAPPING } from '@/constants/references'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { ColorPickerField } from '@/components/forms/color-picker-field'
import { BadgeColor } from '@/constants/color'
import { formatBadgeColorLabel } from '@/lib/color'
import { Badge } from '@/components/ui/badge'

type RefLeadStageFormProps = {
  pageMetaData: PageMetadata
  refLeadStage: Awaited<ReturnType<typeof getRefLeadStageByCode>>
}

export default function RefLeadStageForm({ pageMetaData, refLeadStage }: RefLeadStageFormProps) {
  const router = useRouter()

  const { code } = useParams() as { code: string }

  const isCreate = code === 'add' || !refLeadStage
  const isSystem = refLeadStage?.isSystem

  const REF_OBJ = REF_UNCOMMON_MAPPING.RefLeadStage
  const SINGULAR_TITLE = pluralize.singular(REF_OBJ.title).toLowerCase()

  const defaultValues = useMemo(
    () => ({
      code: '',
      name: '',
      description: '',
      color: '',
      sortOrder: 0,
      isActive: true,
      isDefault: false,
      shouldCreateSapLead: false
    }),
    []
  )

  const values = useMemo(() => {
    if (refLeadStage) return refLeadStage

    if (isCreate) return defaultValues
  }, [isCreate, refLeadStage, defaultValues])

  const form = useForm({
    mode: 'onChange',
    values,
    resetOptions: { keepDirtyValues: true },
    resolver: zodResolver(refLeadStageFormSchema)
  })

  const color = useWatch({ control: form.control, name: 'color' })

  const upsertRefLeadStageAction = useAction(upsertRefLeadStage)

  const { intent, setIntent, consumeIntent } = useSubmitIntent()

  const handleSubmit = async (formValues: RefLeadStageForm) => {
    const submitIntent = consumeIntent()

    try {
      //* `originalCode` tells the action which row to update, the user is free to rename `code` itself
      const response = await upsertRefLeadStageAction.executeAsync({
        originalCode: refLeadStage?.code ?? null,
        ...formValues
      })

      const result = response?.data

      if (result?.error) {
        if (result.paths) {
          result.paths.forEach(({ field, message }) => form.setError(field as keyof RefLeadStageForm, { type: 'custom', message }))
        }

        toast.error(result.message)
        return
      }

      toast.success(result?.message)

      if (result?.data && result?.data?.refLeadStage && 'code' in result?.data?.refLeadStage) {
        //* save and new stays on a blank form, editing hands off to the add page
        if (submitIntent === 'save-new') {
          if (isCreate) {
            router.refresh()
            //* overrides the form-level option so the fields clear
            form.reset(defaultValues, { keepDirtyValues: false })
          } else router.replace(`${REF_OBJ.url}/add`)

          return
        }

        //* same url only when an edit kept its code
        const isSameUrl = !isCreate && result.data.refLeadStage.code === refLeadStage?.code

        //! one call only, a refresh right after replace cancels it
        //! a renamed code 404s on refresh, so a new url navigates
        //* replace, not push, so the old code stays out of history
        if (isSameUrl) router.refresh()
        else router.replace(isCreate ? REF_OBJ.url : `${REF_OBJ.url}/${result.data.refLeadStage.code}`)
      }
    } catch (err: any) {
      logger.error(err, '[REF_LEAD_STAGE_FORM_HANDLE_SUBMIT_ERROR]:')
      toast.error('Something went wrong! Please try again later.')
    }
  }

  return (
    <FormProvider {...form}>
      <form className='flex h-full w-full flex-1 flex-col gap-5' onSubmit={form.handleSubmit(handleSubmit)}>
        <Header title={pageMetaData.title} description={pageMetaData.description}>
          <div className='ml-auto flex items-center gap-2'>
            <TooltipWrapper label='Back'>
              <Button type='button' variant='outline' onClick={() => router.push(REF_OBJ.url)}>
                <Icons.arrowLeft /> Back
              </Button>
            </TooltipWrapper>

            <CanView subject={PERMISSIONS_CODES.REFERENCES} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
              <TooltipWrapper label='Save & New'>
                <LoadingButton
                  type='button'
                  variant='outline-primary'
                  isLoading={upsertRefLeadStageAction.isExecuting && intent === 'save-new'}
                  disabled={upsertRefLeadStageAction.isExecuting}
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
                isLoading={upsertRefLeadStageAction.isExecuting && intent === 'save'}
                disabled={upsertRefLeadStageAction.isExecuting}
                onClick={() => setIntent('save')}
              >
                <Icons.save /> Save
              </LoadingButton>
            </TooltipWrapper>

            {refLeadStage && (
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
                    <DropdownMenuItem onClick={() => router.push(`${REF_OBJ.url}/add`)}>
                      <Icons.plus /> Add
                    </DropdownMenuItem>
                  </CanView>

                  <CanView subject={PERMISSIONS_CODES.REFERENCES} action={PERMISSIONS_ALLOWED_ACTIONS.VIEW}>
                    <DropdownMenuItem onClick={() => router.push(`${REF_OBJ.url}/${refLeadStage.code}/view`)}>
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
                  <ReadOnlyFieldHeader title={REF_OBJ.title} description={`Enter the details of the ${SINGULAR_TITLE}`} />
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
                  <ColorPickerField control={form.control} name='color' label='Color' description='Color of badge when displayed' />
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

                <Column md={6} lg={3}>
                  <SwitchField
                    control={form.control}
                    name='shouldCreateSapLead'
                    label='Create lead in SAP'
                    layout='choice-card'
                    description='Creates the lead in SAP when it enters this stage'
                    extendedProps={{ switchProps: { disabled: isSystem } }}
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
