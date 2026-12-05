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
  
  // URL de l'API backend
  private apiUrl = `${environment.apiUrl}/auth`;

  private currentUserSubject = new BehaviorSubject<UserProfile | null>(this.getStoredUser());
  public currentUser$ = this.currentUserSubject.asObservable();

  private getStoredUser(): UserProfile | null {
    // Vérification de la plateforme pour éviter les erreurs SSR (Server-Side Rendering)
    if (!isPlatformBrowser(this.platformId)) {
      return null;
    }
    try {
      const userJson = localStorage.getItem('anguissa_user');
      return userJson ? JSON.parse(userJson) : null;
    } catch (e) {
      console.error('Erreur lors de la lecture du stockage local', e);
      this.logout();
      return null;
    }
  }

  /**
   * Enregistre un nouveau membre du staff / admin
   */
  register(signupData: SignupData): Observable<any> {
    return this.http.post(`${this.apiUrl}/register`, signupData, {
      responseType: 'text' // Utilisé car votre backend renvoie une simple chaîne de texte "Utilisateur enregistré avec succès !"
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
    return this.currentUserSubject.value;
  }

  isAuthenticated(): boolean {
    return !!this.getToken();
  }
}