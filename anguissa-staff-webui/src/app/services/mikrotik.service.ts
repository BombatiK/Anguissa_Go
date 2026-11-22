import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class MikroTikService {
  private http = inject(HttpClient);
  private apiUrl = 'http://localhost:8080/api/mikrotik/users'; // Ajustez selon votre URL backend

  getActiveUsers(): Observable<any[]> {
    const token = localStorage.getItem('jwt_token');
    const headers = new HttpHeaders({
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}` // Le mot "Bearer " avec un espace est obligatoire !
  });
    
    return this.http.get<any[]>(this.apiUrl, { headers });
  }
}