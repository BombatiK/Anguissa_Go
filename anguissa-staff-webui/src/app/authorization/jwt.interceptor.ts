import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

let isLoggingOut = false;

export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const token = authService.getToken();

  const isAuthEndpoint =
    req.url.includes('/auth/login') ||
    req.url.includes('/auth/register') ||
    req.url.includes('/auth/refresh');

  let authReq = req;
  if (token && !isAuthEndpoint && !req.headers.has('Authorization')) {
    authReq = req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`,
      },
    });
  }

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && !isAuthEndpoint && token) {
        if (!isLoggingOut) {
          isLoggingOut = true;
          const currentUrl = router.url;
          authService.logout();

          if (!currentUrl.startsWith('/login')) {
            router.navigate(['/login'], {
              queryParams: currentUrl ? { returnUrl: currentUrl } : undefined,
            });
          }

          setTimeout(() => {
            isLoggingOut = false;
          }, 1000);
        }
      }
      return throwError(() => error);
    })
  );
};