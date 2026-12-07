import { inject } from '@angular/core';
import { Router, CanActivateFn } from '@angular/router';
import { AuthService } from '../services/auth.service';

function normalizeRole(role: unknown): string {
  if (typeof role === 'string') {
    return role.trim().toUpperCase().replace(/^ROLE_/, '');
  }
  if (role && typeof role === 'object') {
    const r = role as Record<string, unknown>;
    const val = r['name'] ?? r['authority'] ?? r['role'] ?? '';
    return String(val).trim().toUpperCase().replace(/^ROLE_/, '');
  }
  return '';
}

function collectUserRoles(user: unknown): string[] {
  if (!user || typeof user !== 'object') {
    return [];
  }
  const u = user as Record<string, unknown>;
  const rawList: unknown[] = [];

  if (Array.isArray(u['roles'])) {
    rawList.push(...u['roles']);
  }
  if (Array.isArray(u['authorities'])) {
    rawList.push(...u['authorities']);
  }
  if (u['role']) {
    rawList.push(u['role']);
  }

  return Array.from(
    new Set(rawList.map((item) => normalizeRole(item)).filter((name) => name.length > 0))
  );
}

export const authGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!authService.isAuthenticated()) {
    authService.logout();
    router.navigate(['/login'], { queryParams: { returnUrl: state.url } });
    return false;
  }

  const user = authService.getCurrentUser();
  const expectedSingleRole = route.data?.['role'];
  const expectedMultipleRoles = route.data?.['roles'];

  const requiredRoles: string[] = [];
  if (typeof expectedSingleRole === 'string' && expectedSingleRole.trim()) {
    requiredRoles.push(normalizeRole(expectedSingleRole));
  }
  if (Array.isArray(expectedMultipleRoles)) {
    for (const r of expectedMultipleRoles) {
      const normalized = normalizeRole(r);
      if (normalized) {
        requiredRoles.push(normalized);
      }
    }
  }

  if (requiredRoles.length > 0) {
    const userRoles = collectUserRoles(user);
    const hasAccess = requiredRoles.some((reqRole) => userRoles.includes(reqRole));

    if (!hasAccess) {
      router.navigate(['/unauthorized']);
      return false;
    }
  }

  return true;
};