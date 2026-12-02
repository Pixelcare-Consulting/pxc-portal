import { connection } from 'next/server'

import { getSetting } from '@/lib/setting'
import { SETTING_KEYS } from '@/constants/setting'
import AppLogo from '@/components/app-logo'
import ChangePasswordForm from './_components/change-password-form'
import { TrapBack } from './_components/trap-back'

export default async function ChangePasswordPage() {
  //* per request, a saved setting shows on the next load
  await connection()

  const app = await getSetting(SETTING_KEYS.APP)

  return (
    <div className='bg-primary/5 flex min-h-svh items-center justify-center'>
      <div className='flex flex-col gap-7 rounded-md bg-white px-10 py-14 shadow-md'>
        <AppLogo logoId={app.logoId} name={app.name} />

        <div className='flex flex-col items-center gap-1.5 text-center'>
          <h1 className='text-primary text-3xl font-bold tracking-tight sm:text-4xl'>Change Password</h1>
          <p className='text-sm text-balance text-neutral-500'>Change a strong password to protect your account.</p>
        </div>

        <TrapBack />
        <ChangePasswordForm />
      </div>
    </div>
  )
}
