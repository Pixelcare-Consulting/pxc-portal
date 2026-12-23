import { useState } from 'react'

import { LastImport } from '@/types/import'

//* the last import result per module and user, kept in localStorage
//! storage can be blocked or hold junk, so every call is wrapped and a failure just means no saved result
export function useLastImport(moduleName: string, userCode: number | null) {
  const key = userCode ? `pxc:import:${moduleName}:${userCode}` : null

  const [lastImport, setLastImport] = useState<LastImport | null>(() => {
    if (!key || typeof window === 'undefined') return null

    try {
      const value = localStorage.getItem(key)
      const parsed = value ? (JSON.parse(value) as LastImport) : null

      //* drop anything that isn't a saved result
      const isValid = Array.isArray(parsed?.stats?.errors) && !isNaN(new Date(parsed?.finishedAt ?? '').getTime())
      return isValid ? parsed : null
    } catch {
      return null
    }
  })

  const save = (value: LastImport) => {
    setLastImport(value)

    try {
      if (key) localStorage.setItem(key, JSON.stringify(value))
    } catch {}
  }

  const clear = () => {
    setLastImport(null)

    try {
      if (key) localStorage.removeItem(key)
    } catch {}
  }

  return { lastImport, save, clear }
}
