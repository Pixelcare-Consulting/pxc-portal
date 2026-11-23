'use client'

import { useState } from 'react'
import { useFormContext, useWatch } from 'react-hook-form'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/icons'
import { cn } from '@/lib/utils'
import { type UserForm } from '@/schema/user'
import { EmployeeProfileCompany, EmployeeRow } from '@/actions/user-employee-profile'
import EmployeePickerModal from './employee-picker-modal'

type EmployeeProfileSectionProps = {
  className?: string
  companies: EmployeeProfileCompany[]
  currentDbCode: string | null
  isLoading?: boolean
}

//* full name from sap, empty when both are blank so the field shows the code
function toEmployeeName(row: EmployeeRow) {
  return [row.FirstName, row.LastName].filter(Boolean).join(' ').trim()
}

//* one row per active company, each field opens that company's employee picker
export default function EmployeeProfileSection({ className, companies, currentDbCode, isLoading }: EmployeeProfileSectionProps) {
  const { control, setValue } = useFormContext<UserForm>()
  const rows = useWatch({ control, name: 'employeeProfiles' }) || []

  const [pickerIndex, setPickerIndex] = useState<number | null>(null)

  if (isLoading) return <div className={cn('text-muted-foreground text-sm', className)}>Loading companies…</div>
  if (companies.length < 1) return <div className={cn('text-muted-foreground text-sm', className)}>No active companies</div>

  const pickerRow = pickerIndex !== null ? rows[pickerIndex] : null
  const pickerCompany = companies.find((company) => company.dbCode === pickerRow?.dbCode)

  const setRow = (index: number, employeeCode: string, employeeName: string) => {
    setValue(`employeeProfiles.${index}.employeeCode`, employeeCode, { shouldDirty: true })
    setValue(`employeeProfiles.${index}.employeeName`, employeeName, { shouldDirty: true })
  }

  const handleSelect = (row: EmployeeRow) => {
    if (pickerIndex === null) return

    setRow(pickerIndex, row.EmployeeCode ?? '', toEmployeeName(row))
    setPickerIndex(null)
  }

  return (
    <div className={cn('overflow-x-auto rounded-md border', className)}>
      <table className='w-full text-sm'>
        <thead className='bg-muted/50 text-left'>
          <tr>
            <th className='w-1/4 border-b px-3 py-2 font-semibold'>Company</th>
            <th className='w-1/4 border-b px-3 py-2 font-semibold'>Database</th>
            <th className='border-b px-3 py-2 font-semibold'>Employee</th>
          </tr>
        </thead>

        <tbody>
          {companies.map((company) => {
            //* the form holds every company, find this one's row by position
            const index = rows.findIndex((row) => row.dbCode === company.dbCode)
            if (index < 0) return null

            const { employeeCode, employeeName } = rows[index]

            return (
              <tr key={company.dbCode} className='border-b last:border-b-0'>
                <td className='px-3 py-2 align-middle'>
                  <div className='flex items-center gap-2'>
                    <span>{company.name}</span>
                    {company.dbCode === currentDbCode && (
                      <Badge variant='green' className='shrink-0'>
                        Active
                      </Badge>
                    )}
                  </div>
                </td>

                <td className='text-muted-foreground px-3 py-2 align-middle break-all'>{company.dbCode}</td>

                <td className='min-w-64 px-3 py-2 align-middle'>
                  {/* //* the whole field opens the picker */}
                  <div className='relative'>
                    <button
                      type='button'
                      aria-label={`${company.name} employee`}
                      onClick={() => setPickerIndex(index)}
                      className={cn(
                        'border-input bg-background flex h-9 w-full items-center gap-2 rounded-md border px-3 pr-9 text-left text-sm shadow-xs',
                        'hover:border-primary focus-visible:ring-ring/50 outline-none focus-visible:ring-3'
                      )}
                    >
                      <Icons.search className='text-muted-foreground size-4 shrink-0' />
                      {employeeCode ? (
                        <span className='truncate font-medium'>{employeeName ? `${employeeName} (${employeeCode})` : employeeCode}</span>
                      ) : (
                        <span className='text-muted-foreground'>Select employee</span>
                      )}
                    </button>

                    {employeeCode && (
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon-sm'
                        aria-label={`Clear ${company.name} employee`}
                        className='absolute top-1/2 right-1 -translate-y-1/2'
                        onClick={() => setRow(index, '', '')}
                      >
                        <Icons.x />
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <EmployeePickerModal
        isOpen={pickerIndex !== null}
        dbCode={pickerRow?.dbCode ?? null}
        dbName={pickerCompany?.name ?? pickerRow?.dbCode ?? ''}
        selectedEmployeeCode={pickerRow?.employeeCode || null}
        onSelect={handleSelect}
        onClose={() => setPickerIndex(null)}
      />
    </div>
  )
}
