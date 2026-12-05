import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export function extractRoleNames(authService: AuthService): string[] {
  const user = authService.getCurrentUser?.() as
    | { roles?: Array<string | { name?: string; authority?: string }> }
    | null;

  const roles: string[] = [];
  if (user?.roles && Array.isArray(user.roles)) {
    for (const r of user.roles) {
      if (typeof r === 'string') {
        roles.push(r);
      } else if (r?.name) {
        roles.push(r.name);
      } else if (r?.authority) {
        roles.push(r.authority);
      }
    }
  }
  return roles.map((r) => String(r).toUpperCase());
}

export function isOnlyProspectionRole(roles: string[]): boolean {
  if (!roles.length) {
    return false;
  }
  const hasProspection = roles.includes('ROLE_PROSPECTION') || roles.includes('PROSPECTION');
  const hasOtherAppRole = roles.some(
    (r) =>
      r === 'ROLE_ADMIN' ||
      r === 'ADMIN' ||
      r === 'ROLE_SUPER_ADMIN' ||
      r === 'SUPER_ADMIN' ||
      r === 'ROLE_FINANCE' ||
      r === 'FINANCE'
  );
  return hasProspection && !hasOtherAppRole;
}

export const prospectionOnlyGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const roles = extractRoleNames(authService);
  if (isOnlyProspectionRole(roles)) {
    return router.createUrlTree(['/prospect']);
  }
  return true;
};