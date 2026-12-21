//* built once, Intl formatters are slow to create
const FULL = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const COMPACT = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })

//* full numbers read better until they crowd the card
const COUNT_COMPACT_FROM = 10_000

export function isCompacted(n: number) {
  return Math.abs(n) >= COUNT_COMPACT_FROM
}

//* 1,240 then 12.5K
export function formatCount(n: number) {
  return isCompacted(n) ? COMPACT.format(n) : FULL.format(n)
}
