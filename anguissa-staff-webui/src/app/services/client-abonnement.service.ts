import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Abonnement, Client } from '../models/client-abonnement.model';

export interface SyncMikrotikSummary {
  status: string;
  purged?: boolean;
  totalMikrotikUsers: number;
  created: number;
  updated: number;
  unchanged: number;
}

export interface RenouvellementPayload {
  profilOffre?: string;
  jours?: number;
  puissanceSignal?: number | null;
}

export type CreateClientPayload = Client & {
  profilOffre?: string;
};

@Injectable({ providedIn: 'root' })
export class ClientAbonnementService {
  private readonly http = inject(HttpClient);
  private readonly clientsUrl = `${environment.apiUrl}/clients`;
  private readonly abonnementsUrl = `${environment.apiUrl}/abonnements`;

  getClients(): Observable<Client[]> {
    return this.http.get<Client[]>(this.clientsUrl);
  }

  importFromMikrotik(purge = true): Observable<SyncMikrotikSummary> {
    const params = new HttpParams().set('purge', String(purge));
    return this.http.post<SyncMikrotikSummary>(`${this.clientsUrl}/import-mikrotik`, {}, { params });
  }

  syncFromMikrotik(): Observable<SyncMikrotikSummary> {
    return this.http.post<SyncMikrotikSummary>(`${this.clientsUrl}/sync-mikrotik`, {});
  }

  createClient(client: CreateClientPayload): Observable<Client> {
    return this.http.post<Client>(this.clientsUrl, client);
  }

  updateClient(id: number, client: Partial<CreateClientPayload>): Observable<Client> {
    return this.http.put<Client>(`${this.clientsUrl}/${id}`, client);
  }

  deleteClient(id: number): Observable<void> {
    return this.http.delete<void>(`${this.clientsUrl}/${id}`);
  }

  getAbonnementsByClient(clientId: number): Observable<Abonnement[]> {
    return this.http.get<Abonnement[]>(`${this.abonnementsUrl}/client/${clientId}`);
  }

  createAbonnement(clientId: number, abonnement: Abonnement): Observable<Abonnement> {
    return this.http.post<Abonnement>(`${this.abonnementsUrl}/client/${clientId}`, abonnement);
  }

  updateAbonnement(id: number, abonnement: Partial<Abonnement>): Observable<Abonnement> {
    return this.http.put<Abonnement>(`${this.abonnementsUrl}/${id}`, abonnement);
  }

  deleteAbonnement(id: number): Observable<void> {
    return this.http.delete<void>(`${this.abonnementsUrl}/${id}`);
  }

  desactiverClient(clientId: number): Observable<unknown> {
    return this.http.post(`${this.clientsUrl}/${clientId}/desactiver`, {});
  }

  activerClient(clientId: number): Observable<unknown> {
    return this.http.post(`${this.clientsUrl}/${clientId}/activer`, {});
  }

  renouvelerAbonnement30Jours(
    abonnementId: number,
    payload: RenouvellementPayload = { jours: 30 }
  ): Observable<unknown> {
    return this.http.post(`${this.abonnementsUrl}/${abonnementId}/renouveler`, payload);
  }

  getUserProfiles(): Observable<string[]> {
    return this.http.get<string[]>(`${this.clientsUrl}/profiles`);
  }
}