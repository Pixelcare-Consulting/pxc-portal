import type { Metadata } from 'next'
import { Geist } from 'next/font/google'
import { connection } from 'next/server'
import NextTopLoader from 'nextjs-toploader'

import '../styles/globals.css'
import { TooltipProvider } from '@/components/ui/tooltip'
import TailwindIndicatorProvider from '@/components/providers/tailwind-indicator-provider'
import ToastProvider from '@/components/providers/toast-provider'
import { ThemeProvider } from '@/components/providers/theme-provider'
import { getSetting, hasSetting } from '@/lib/setting'
import { buildThemeCss } from '@/lib/theme'
import { logger } from '@/lib/logger'
import { SETTING_KEYS, SETTINGS_APP_MARK_URL } from '@/constants/setting'
import { getThemePresetColors } from '@/constants/theme-presets'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin']
})

export async function generateMetadata(): Promise<Metadata> {
  //* per request, a saved setting shows on the next load
  await connection()

  const app = await getSetting(SETTING_KEYS.APP)

  return {
    title: app.fullName,
    description: app.description ?? undefined,
    //! favicon lives in public, an app/favicon.ico would always win over this
    icons: { icon: app.markId ? `${SETTINGS_APP_MARK_URL}?v=${app.markId}` : '/favicon.ico' }
  }
}

//* only a saved theme overrides globals.css, so an unsaved app looks as it always did
async function getThemeCss() {
  try {
    if (!(await hasSetting(SETTING_KEYS.THEME))) return null
    const { preset } = await getSetting(SETTING_KEYS.THEME)
    return buildThemeCss(getThemePresetColors(preset))
  } catch (err: any) {
    logger.error(err, '[GET_THEME_CSS_ERROR]:')
    return null
  }
}

export default async function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  await connection()

  const themeCss = await getThemeCss()

  return (
    <html lang='en' className='h-full scroll-smooth' data-scroll-behavior='smooth' suppressHydrationWarning>
      <head>{themeCss && <style id='app-theme'>{themeCss}</style>}</head>
      <body className={`${geistSans.className} h-full overflow-hidden antialiased`}>
        <ThemeProvider attribute='class' forcedTheme='light' disableTransitionOnChange>
          <TooltipProvider>
            <ToastProvider>
              <NextTopLoader
                color='var(--loading-bar)'
                initialPosition={0.08}
                crawlSpeed={200}
                height={4}
                crawl={true}
                showSpinner={false}
                easing='ease'
                speed={200}
                zIndex={1600}
                showAtBottom={false}
              />

              {children}
              <TailwindIndicatorProvider />
            </ToastProvider>
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
