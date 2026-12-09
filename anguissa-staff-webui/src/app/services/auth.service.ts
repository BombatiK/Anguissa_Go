import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { UserProfile } from '../models/user.model';
import { environment } from '../../environments/environment';

export interface SignupData {
  username: string;
  email: string;
  password: string;
  roles: string[]; // Tableau de chaînes (ex: ['staff'] ou ['admin'])
}

export type SessionAlertReason = 'jwt-expired' | 'backend-down';

export interface SessionAlert {
  type: SessionAlertReason;
  message: string;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private platformId = inject(PLATFORM_ID);
  private apiUrl = `${environment.apiUrl}/auth`;

  private currentUserSubject = new BehaviorSubject<UserProfile | null>(this.getStoredUser());
  public currentUser$ = this.currentUserSubject.asObservable();

  private sessionAlertSubject = new BehaviorSubject<SessionAlert | null>(null);
  public sessionAlert$ = this.sessionAlertSubject.asObservable();

  private handlingSessionLoss = false;

  private getStoredUser(): UserProfile | null {
    if (!isPlatformBrowser(this.platformId)) {
      return null;
    }
    try {
      const userJson = localStorage.getItem('anguissa_user');
      return userJson ? JSON.parse(userJson) : null;
    } catch (e) {
      console.error('Erreur lors de la lecture du stockage local', e);
      return null;
    }
  }

  register(signupData: SignupData): Observable<any> {
    return this.http.post(`${this.apiUrl}/register`, signupData, {
      responseType: 'text'
    });
  }

  login(username: string, password: string): Observable<UserProfile> {
    return this.http.post<UserProfile>(`${this.apiUrl}/login`, { username, password })
      .pipe(
        tap((user: UserProfile) => {
          if (isPlatformBrowser(this.platformId)) {
            localStorage.setItem('anguissa_user', JSON.stringify(user));
            if (user?.token) {
              localStorage.setItem('jwt_token', user.token);
            }
          }
          this.sessionAlertSubject.next(null);
          this.currentUserSubject.next(user);
        })
      );
  }

  logout(redirectToLogin = false, reason?: SessionAlertReason, customMessage?: string): void {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('anguissa_user');
      localStorage.removeItem('jwt_token');
    }
    this.currentUserSubject.next(null);

    if (redirectToLogin && isPlatformBrowser(this.platformId)) {
      const currentUrl = this.router.url || '';
      if (!currentUrl.startsWith('/login')) {
        this.router.navigate(['/login'], {
          queryParams: reason ? { reason } : undefined
        });
      }
    }

    if (customMessage && reason) {
      this.sessionAlertSubject.next({ type: reason, message: customMessage });
    }
  }

  clearSessionAlert(): void {
    this.sessionAlertSubject.next(null);
  }

  getToken(): string | null {
    if (!isPlatformBrowser(this.platformId)) {
      return null;
    }
    return localStorage.getItem('jwt_token');
  }

  getCurrentUser(): UserProfile | null {
    if (!this.currentUserSubject.value) {
      const stored = this.getStoredUser();
      if (stored) {
        this.currentUserSubject.next(stored);
      }
    }
    return this.currentUserSubject.value;
  }

  isTokenExpired(token?: string | null): boolean {
    const rawToken = token ?? this.getToken();
    if (!rawToken) {
      return true;
    }
    const parts = rawToken.split('.');
    if (parts.length !== 3) {
      return false;
    }
    try {
      const base64Url = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64Url.padEnd(base64Url.length + ((4 - (base64Url.length % 4)) % 4), '=');
      const payload = JSON.parse(atob(padded));
      if (typeof payload?.exp !== 'number') {
        return false;
      }
      const nowSeconds = Math.floor(Date.now() / 1000);
      return payload.exp <= nowSeconds;
    } catch {
      return false;
    }
  }

  isAuthenticated(): boolean {
    const token = this.getToken();
    if (!token) {
      return false;
    }
    if (this.isTokenExpired(token)) {
      this.handleJwtExpired();
      return false;
    }
    return true;
  }

  handleJwtExpired(customMessage?: string): void {
    this.triggerForcedLogout(
      'jwt-expired',
      customMessage || 'Votre session a expiré (JWT expiré). Veuillez vous reconnecter.'
    );
  }

  handleBackendDisconnected(customMessage?: string): void {
    this.triggerForcedLogout(
      'backend-down',
      customMessage || 'Connexion au serveur backend interrompue. Vous avez été déconnecté.'
    );
  }

  handleHttpError(err: unknown): void {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504) {
        this.handleBackendDisconnected();
        return;
      }

      const rawMsg = `${err.error?.message ?? ''} ${err.error?.error ?? ''} ${err.message ?? ''}`.toLowerCase();
      const looksLikeExpiredJwt =
        rawMsg.includes('expired') ||
        rawMsg.includes('expiré') ||
        rawMsg.includes('jwt');

      if (err.status === 401 || (err.status === 403 && looksLikeExpiredJwt)) {
        this.handleJwtExpired();
      }
    } else if ((err as { name?: string })?.name === 'TimeoutError') {
      this.handleBackendDisconnected('Le serveur backend ne répond plus (délai dépassé).');
    }
  }

  private triggerForcedLogout(type: SessionAlertReason, message: string): void {
    if (this.handlingSessionLoss) {
      return;
    }
    this.handlingSessionLoss = true;

    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('anguissa_user');
      localStorage.removeItem('jwt_token');
    }
    this.currentUserSubject.next(null);
    this.sessionAlertSubject.next({ type, message });

    if (isPlatformBrowser(this.platformId)) {
      const currentUrl = this.router.url || '';
      if (!currentUrl.startsWith('/login')) {
        this.router.navigate(['/login'], {
          queryParams: { reason: type }
        }).finally(() => {
          setTimeout(() => {
            this.handlingSessionLoss = false;
          }, 1000);
        });
        return;
      }
    }

    setTimeout(() => {
      this.handlingSessionLoss = false;
    }, 1000);
  }
}