import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError, timeout } from 'rxjs';
import { AuthService } from '../services/auth.service';

let isLoggingOut = false;

export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const isAuthEndpoint =
    req.url.includes('/auth/login') ||
    req.url.includes('/auth/register') ||
    req.url.includes('/auth/refresh');

  const token = authService.getToken();

  if (token && !isAuthEndpoint && authService.isTokenExpired(token)) {
    triggerSessionReset(
      authService,
      router,
      'jwt-expired',
      'Votre session a expiré (JWT expiré). Veuillez vous reconnecter.'
    );
    return throwError(() => new Error('JWT expiré'));
  }

  let authReq = req;
  if (token && !isAuthEndpoint && !req.headers.has('Authorization')) {
    authReq = req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`,
      },
    });
  }

  return next(authReq).pipe(
    timeout(15000),
    catchError((error: unknown) => {
      if (isAuthEndpoint) {
        return throwError(() => error);
      }

      if ((error as { name?: string })?.name === 'TimeoutError') {
        if (token) {
          triggerSessionReset(
            authService,
            router,
            'backend-down',
            'Connexion au serveur backend interrompue (délai dépassé). Vous avez été déconnecté.'
          );
        } else {
          authService.handleBackendDisconnected(
            'Connexion au serveur backend interrompue (délai dépassé).'
          );
        }
        return throwError(() => error);
      }

      if (error instanceof HttpErrorResponse) {
        const isBackendCut =
          error.status === 0 ||
          error.status === 502 ||
          error.status === 503 ||
          error.status === 504;

        if (isBackendCut) {
          if (token) {
            triggerSessionReset(
              authService,
              router,
              'backend-down',
              'Connexion au serveur backend coupée. Vous avez été déconnecté.'
            );
          } else {
            authService.handleBackendDisconnected(
              'Connexion au serveur backend coupée.'
            );
          }
          return throwError(() => error);
        }

        const rawMsg = `${error.error?.message ?? ''} ${error.error?.error ?? ''} ${error.message ?? ''}`.toLowerCase();
        const looksLikeExpiredJwt =
          rawMsg.includes('expired') ||
          rawMsg.includes('expiré') ||
          rawMsg.includes('jwt');

        const isJwtExpired =
          (error.status === 401 || (error.status === 403 && looksLikeExpiredJwt)) &&
          Boolean(token);

        if (isJwtExpired) {
          triggerSessionReset(
            authService,
            router,
            'jwt-expired',
            'Votre session a expiré (JWT expiré). Veuillez vous reconnecter.'
          );
        }
      }

      return throwError(() => error);
    })
  );
};

function triggerSessionReset(
  authService: AuthService,
  router: Router,
  reason: 'jwt-expired' | 'backend-down',
  message: string
): void {
  if (isLoggingOut) {
    return;
  }
  isLoggingOut = true;

  const currentUrl = router.url;
  authService.logout(false, reason, message);

  if (!currentUrl.startsWith('/login')) {
    router
      .navigate(['/login'], {
        queryParams: {
          reason,
          ...(currentUrl ? { returnUrl: currentUrl } : {}),
        },
      })
      .finally(() => {
        setTimeout(() => {
          isLoggingOut = false;
        }, 1000);
      });
  } else {
    setTimeout(() => {
      isLoggingOut = false;
    }, 1000);
  }
}