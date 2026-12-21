import type { OpportunityStatus } from '@/prisma/generated/client'
import type { BigNumber } from 'mathjs'

import { add } from '@/lib/math'

//* shown when an opportunity lists no products, display text only
export const NO_PRODUCTS_LABEL = 'Not sure'

export const OPPORTUNITY_STATUS_OPTIONS: { value: OpportunityStatus; label: string }[] = [
  { value: 'OPEN', label: 'Open' },
  { value: 'WON', label: 'Won' },
  { value: 'LOST', label: 'Lost' }
]

//* won and lost stages close an opportunity
export function isClosedOpportunityStatus(status?: string | null) {
  return status === 'WON' || status === 'LOST'
}

//* prisma decimals can't cross to a client component, so value goes as a string
export function toOpportunityRow<T extends { value: { toString(): string } | null }>(row: T): Omit<T, 'value'> & { value: string | null } {
  return { ...row, value: row.value === null ? null : row.value.toString() }
}

//* 'PHP 12,500.00', blank when there is no value
export function toOpportunityValueLabel(value: string | null, currency?: string | null) {
  if (value === null) return ''

  const amount = Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return currency ? `${currency} ${amount}` : amount
}

type PipelineSource = { value: string | null; currency: string | null; stage: { status: OpportunityStatus } }

type PipelineRow = {
  currency: string
  open: BigNumber
  won: BigNumber
  openCount: number
  wonCount: number
  lostCount: number
}

//* one row per currency, currencies are never added together
export function toLeadPipeline(opportunities: PipelineSource[]) {
  const rows = new Map<string, PipelineRow>()

  for (const { value, currency, stage } of opportunities) {
    const key = currency ?? ''
    const row = rows.get(key) ?? {
      currency: key,
      open: add(),
      won: add(),
      openCount: 0,
      wonCount: 0,
      lostCount: 0
    }

    if (stage.status === 'OPEN') {
      row.open = add(row.open, value)
      row.openCount++
    }

    if (stage.status === 'WON') {
      row.won = add(row.won, value)
      row.wonCount++
    }

    if (stage.status === 'LOST') row.lostCount++

    rows.set(key, row)
  }

  return Array.from(rows.values(), (row) => ({
    ...row,
    open: row.open.toString(),
    won: row.won.toString()
  }))
}
