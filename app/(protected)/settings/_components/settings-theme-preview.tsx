'use client'

import { ThemeColors } from '@/constants/theme-presets'
import { getForegroundFor } from '@/lib/theme'
import { Icons } from '@/components/icons'

type SettingsThemePreviewProps = { colors: ThemeColors }

//* a small mock of the app, painted from the picked theme
export default function SettingsThemePreview({ colors: theme }: SettingsThemePreviewProps) {
  const primaryText = getForegroundFor(theme.primary)
  const panelText = getForegroundFor(theme.signinPanel)

  return (
    <div className='flex flex-col gap-3 sm:flex-row'>
      <div
        className='flex w-full flex-col gap-1 rounded-lg p-3 sm:w-48'
        style={{ background: theme.sidebarBackground, color: theme.sidebarText }}
      >
        <span className='px-2 pb-1 text-xs font-semibold'>Sidebar</span>
        <span
          className='flex items-center gap-2 rounded-md px-2 py-1.5 text-sm'
          style={{ background: `color-mix(in oklch, ${theme.sidebarAccent} 15%, transparent)`, color: theme.sidebarAccent }}
        >
          <Icons.dashboard className='size-4' /> Active item
        </span>
        <span className='flex items-center gap-2 px-2 py-1.5 text-sm'>
          <Icons.users className='size-4' /> Other item
        </span>
      </div>

      <div className='flex flex-1 flex-col gap-3 rounded-lg border p-3'>
        <div className='h-1 w-2/3 rounded-full' style={{ background: theme.loadingBar }} />

        <div className='flex flex-wrap items-center gap-3'>
          <span className='rounded-md px-3 py-1.5 text-sm font-medium' style={{ background: theme.primary, color: primaryText }}>
            Primary button
          </span>
          <span className='flex items-center gap-1 text-sm' style={{ color: theme.primary }}>
            <Icons.restore className='size-4' /> Restore
          </span>
        </div>

        <p className='text-sm'>
          Search result with a{' '}
          <mark
            className='text-foreground rounded-sm px-0.5 font-medium'
            style={{ background: `color-mix(in oklch, ${theme.highlight} 25%, transparent)` }}
          >
            highlighted
          </mark>{' '}
          word
        </p>

        {/* //* mock of the sign-in page's right side panel */}
        <div className='flex flex-col gap-1'>
          <span className='text-muted-foreground text-xs'>Sign-in page, right side</span>
          <div className='rounded-md p-3' style={{ background: theme.signinPanel, color: panelText }}>
            <p className='text-xs font-semibold tracking-widest' style={{ color: theme.signinAccent }}>
              WELCOME
            </p>
            <p className='text-sm font-bold'>
              Built for the people <span style={{ color: theme.signinAccent }}>behind the projects.</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
