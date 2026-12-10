import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export interface WahaSendPayload {
  session?: string;
  chatId?: string;
  telephone?: string;
  titre?: string;
  text: string;
}

export interface WahaSendApiResponse {
  success: boolean;
  chatId?: string;
  message?: string;
  error?: string;
  response?: string;
}

@Injectable({
  providedIn: 'root'
})
export class MikroTikService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/mikrotik/users`;
  private wahaSendUrl = `${environment.apiUrl}/mikrotik/waha/sendText`;

  private buildAuthHeaders(skipAuthLogout = false): HttpHeaders {
    const token = localStorage.getItem('jwt_token');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    };
    if (skipAuthLogout) {
      headers['X-Skip-Auth-Logout'] = 'true';
    }
    return new HttpHeaders(headers);
  }

  getActiveUsers(): Observable<any[]> {
    return this.http.get<any[]>(this.apiUrl, { headers: this.buildAuthHeaders() });
  }

  sendWahaNotification(payload: WahaSendPayload): Observable<WahaSendApiResponse> {
    return this.http
      .post<WahaSendApiResponse>(this.wahaSendUrl, payload, {
        headers: this.buildAuthHeaders(true)
      })
      .pipe(
        catchError((err: HttpErrorResponse) => {
          const backendMsg =
            (typeof err?.error === 'string' && err.error.trim()) ||
            err?.error?.message ||
            err?.error?.error ||
            (err.status === 0
              ? 'Serveur backend inaccessible (vérifiez la connexion réseau).'
              : `Erreur serveur (HTTP ${err.status})`);

          return of({
            success: false,
            chatId: payload.chatId,
            message: backendMsg
          });
        })
      );
  }
}