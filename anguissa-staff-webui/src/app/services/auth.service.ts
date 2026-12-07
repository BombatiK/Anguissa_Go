import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { UserProfile } from '../models/user.model';
import { environment } from '../../environments/environment';

export interface SignupData {
  username: string;
  email: string;
  password: string;
  roles: string[]; // Tableau de chaînes (ex: ['staff'] ou ['admin'])
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private http = inject(HttpClient);
  private platformId = inject(PLATFORM_ID);
  private apiUrl = `${environment.apiUrl}/auth`;

  private currentUserSubject = new BehaviorSubject<UserProfile | null>(this.getStoredUser());
  public currentUser$ = this.currentUserSubject.asObservable();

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
          this.currentUserSubject.next(user);
        })
      );
  }

  logout(): void {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('anguissa_user');
      localStorage.removeItem('jwt_token');
    }
    this.currentUserSubject.next(null);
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

  isAuthenticated(): boolean {
    return Boolean(this.getToken());
  }
}