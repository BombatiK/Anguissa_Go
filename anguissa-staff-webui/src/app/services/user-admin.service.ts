import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface AppUserAdmin {
  id: number;
  username: string;
  email: string;
  roles: string[];
}

export interface UpdateUserAdminPayload {
  username: string;
  email: string;
  password?: string;
  roles: string[];
}

@Injectable({ providedIn: 'root' })
export class UserAdminService {
  private http = inject(HttpClient);
  private baseUrl = `${environment.apiUrl}/admin/users`;

  getAllUsers(): Observable<AppUserAdmin[]> {
    return this.http.get<AppUserAdmin[]>(this.baseUrl);
  }

  getAllRoles(): Observable<{ id: number; name: string }[]> {
    return this.http.get<{ id: number; name: string }[]>(`${environment.apiUrl}/roles`);
  }

  updateUser(id: number, payload: UpdateUserAdminPayload): Observable<AppUserAdmin> {
    return this.http.put<AppUserAdmin>(`${this.baseUrl}/${id}`, payload);
  }

  deleteUser(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}