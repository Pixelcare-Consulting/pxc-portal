import { ReadonlyURLSearchParams } from 'next/navigation'

//* update the url only, router.replace refetches the whole page from the server
export const handleTabChange = (searchParams: ReadonlyURLSearchParams, value: string) => {
  const params = new URLSearchParams(searchParams.toString())
  params.set('tab', value)
  window.history.replaceState(null, '', `?${params.toString()}`)
}
