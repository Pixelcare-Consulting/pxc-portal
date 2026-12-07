import { Suspense } from 'react'
import { connection } from 'next/server'

import { getSettings } from '@/lib/setting'
import { cn } from '@/lib/utils'
import { SETTING_KEYS } from '@/constants/setting'
import AppLogo from '@/components/app-logo'
import SigninForm from './_components/signin-form'

//* logo dots, empty slot drawn as a dashed ring
const LOGO_DOTS = [
  'bg-signin-accent',
  'bg-primary-light',
  'bg-primary',
  'border-2 border-dashed border-signin-accent',
  'bg-primary-dark',
  'bg-signin-accent-muted'
]

const KEY_POINT_DOT_COLORS = ['bg-signin-accent', 'bg-primary-light', 'bg-signin-accent-muted']

export default async function SigninPage() {
  //* per request, a saved setting shows on the next load
  await connection()

  const settings = await getSettings()
  const app = settings[SETTING_KEYS.APP]
  const signin = settings[SETTING_KEYS.SIGNIN]

  return (
    <div className='grid min-h-svh lg:grid-cols-2'>
      <div className='flex flex-col gap-4 p-6 md:p-10'>
        <div className='flex flex-1'>
          <div className='flex flex-1 flex-col items-center justify-center gap-4'>
            <div className='w-full max-w-sm'>
              <div className='flex flex-col gap-8 px-10 py-14'>
                <AppLogo logoId={app.logoId} name={app.name} />

                <div className='flex flex-col items-center gap-1.5 text-center'>
                  <h1 className='from-primary to-primary-dark bg-linear-to-r bg-clip-text text-3xl font-bold tracking-tight text-transparent sm:text-4xl'>
                    Welcome Back!
                  </h1>
                  <p className='text-sm text-balance text-neutral-500'>Enter your credentials to access your account</p>
                </div>

                <Suspense>
                  <SigninForm />
                </Suspense>
              </div>
            </div>

            <p className='text-center text-xs text-neutral-500'>
              © {new Date().getFullYear()} {app.name} | {app.company}. All rights reserved.
            </p>
          </div>
        </div>
      </div>

      <div className='text-signin-panel-foreground relative hidden flex-col overflow-hidden bg-[radial-gradient(120%_90%_at_100%_0%,var(--primary)_0%,var(--signin-panel)_45%,var(--signin-panel-dark)_100%)] p-10 lg:flex lg:min-h-160 lg:justify-end xl:p-14'>
        <div className='absolute inset-0 [background-image:radial-gradient(circle,#ffffff22_1.5px,transparent_1.6px)] [mask-image:linear-gradient(160deg,#000_10%,transparent_70%)] [background-size:28px_28px]' />

        <div className='absolute top-10 right-10 grid -rotate-14 grid-cols-3 gap-3 xl:top-12 xl:right-12 2xl:gap-4'>
          {LOGO_DOTS.map((dot, i) => (
            <span key={i} className={cn('size-10 rounded-full xl:size-12 2xl:size-14', dot)} />
          ))}
        </div>

        {/* eyebrow lines up with the form's welcome heading */}
        <div className='absolute inset-x-10 top-[calc(50%-110px)] xl:inset-x-14'>
          {signin.eyebrow && <p className='text-signin-accent text-xs font-semibold tracking-[0.22em]'>{signin.eyebrow}</p>}

          <h2 className='mt-4 text-[44px] leading-[1.05] font-extrabold tracking-[-0.035em] xl:text-[50px] 2xl:text-[56px]'>
            <span className='block'>{signin.title}</span>
            {signin.titleHighlight && <span className='text-signin-accent block'>{signin.titleHighlight}</span>}
          </h2>

          {signin.description && (
            <p className='text-signin-panel-foreground/75 mt-5 max-w-120 text-base leading-[1.65] xl:text-lg'>{signin.description}</p>
          )}

          {signin.keyPoints.length > 0 && (
            <ul className='mt-7 flex max-w-xl flex-wrap gap-2.5'>
              {signin.keyPoints.map((keyPoint, i) => (
                <li
                  key={`${keyPoint.label}-${i}`}
                  className='border-signin-panel-foreground/15 bg-signin-panel-foreground/7 flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-medium backdrop-blur-sm'
                >
                  <span className={cn('size-2 rounded-full', KEY_POINT_DOT_COLORS[i % KEY_POINT_DOT_COLORS.length])} />
                  {keyPoint.label}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className='relative flex flex-wrap items-center justify-between gap-4 text-xs font-semibold tracking-[0.12em]'>
          {signin.offices.length > 0 && (
            <ul className='text-signin-panel-foreground/60 flex gap-5 uppercase'>
              {signin.offices.map((office, i) => (
                <li key={`${office.label}-${i}`} className='flex items-center gap-1.5'>
                  <span className='bg-signin-accent size-1.5 rounded-full' />
                  {office.label}
                </li>
              ))}
            </ul>
          )}

          {signin.tagLine && <p className='text-signin-accent tracking-[0.3em]'>{signin.tagLine}</p>}
        </div>
      </div>
    </div>
  )
}
