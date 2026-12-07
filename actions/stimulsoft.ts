'use server'

import { action, authenticationMiddleware } from '@/lib/safe-action'

//* stimulsoft checks the key in the browser, so it has to go there
export const getStimulsoftLicenseKeyClient = action.use(authenticationMiddleware).action(async () => {
  return process.env.STIMULSOFT_LICENSE_KEY ?? ''
})
