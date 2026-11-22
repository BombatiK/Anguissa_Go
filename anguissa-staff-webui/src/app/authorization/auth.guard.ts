import { inject } from '@angular/core';
import { Router, CanActivateFn } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  // 1. Vérifie si l'utilisateur est authentifié
  if (!authService.isAuthenticated()) {
    authService.logout();
    router.navigate(['/login'], { queryParams: { returnUrl: state.url } });
    return false;
  }

  // 2. Récupère l'utilisateur connecté
  const user = authService.getCurrentUser();
  const expectedRole = route.data?.['role'];

  // 3. Si un rôle spécifique est requis par la route
  if (typeof expectedRole === 'string') {
    // Sécurisation contre les tableaux de rôles nuls ou absents
    const hasRole = user?.roles?.some((role: any) => role.name === expectedRole) ?? false;

    if (!hasRole) {
      // Redirection si l'utilisateur n'a pas le bon rôle
      router.navigate(['/unauthorized']);
      return false;
    }
  }

  // Tout est bon, on laisse passer
  return true;
};