import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const superAdminGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const user = authService.getCurrentUser();

  const isSuperAdmin = user?.roles?.some((r) => r.name === 'ROLE_SUPER_ADMIN') ?? false;
  if (isSuperAdmin) {
    return true;
  }

  return router.createUrlTree(['/admin/dashboard']);
};