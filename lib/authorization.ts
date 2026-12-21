import { redirect } from 'next/navigation'

import { UNAUTHORIZED_ROUTE } from '@/constants/common'
import { PERMISSIONS_ALLOWED_ACTIONS } from '@/constants/permission'
import { Action, AppAbility, Subject } from './rbac'

//! page guards fail closed, no session or no ability redirects instead of rendering
//* takes an already-resolved ability so pages keep fetching it in parallel with their record
export function authorizePage(ability: AppAbility, action: Action, subject: Subject) {
  if (!ability?.can(action, subject)) redirect(UNAUTHORIZED_ROUTE)
}

//* drops a list read's show deleted flag unless the user can restore that subject
export function withShowDeletedAllowed<T extends { isShowDeleted?: boolean }>(ability: AppAbility, subject: Subject, params: T): T {
  const canRestore = !!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.RESTORE, subject)
  return { ...params, isShowDeleted: !!params.isShowDeleted && canRestore }
}
