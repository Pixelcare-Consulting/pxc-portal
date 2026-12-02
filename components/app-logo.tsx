'use client'

import { useState } from 'react'

import { SETTINGS_APP_LOGO_URL } from '@/constants/setting'
import { cn } from '@/lib/utils'

type AppLogoProps = { logoId: string | null; name: string; className?: string }

//* the uploaded logo, or the app name when there is none or it fails to load
export default function AppLogo({ logoId, name, className }: AppLogoProps) {
  const [isBroken, setIsBroken] = useState(false)

  if (!logoId || isBroken) {
    return (
      <span
        className={cn('from-primary to-primary-dark mx-auto bg-linear-to-r bg-clip-text text-2xl font-bold text-transparent', className)}
      >
        {name}
      </span>
    )
  }

  return (
    <img
      src={`${SETTINGS_APP_LOGO_URL}?v=${logoId}`}
      alt={name}
      className={cn('mx-auto h-12 w-auto', className)}
      //! an image that failed before hydration never fires onError, so check it on mount too
      ref={(img) => {
        if (img?.complete && img.naturalWidth === 0) setIsBroken(true)
      }}
      onError={() => setIsBroken(true)}
    />
  )
}
