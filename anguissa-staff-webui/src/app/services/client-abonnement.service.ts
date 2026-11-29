import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Abonnement, Client } from '../models/client-abonnement.model';

export interface SyncMikrotikSummary {
    status: string;
    totalMikrotikUsers: number;
    created: number;
    updated: number;
    unchanged: number;
}

@Injectable({ providedIn: 'root' })
export class ClientAbonnementService {
    private readonly http = inject(HttpClient);
    private readonly clientsUrl = `${environment.apiUrl}/clients`;
    private readonly abonnementsUrl = `${environment.apiUrl}/abonnements`;

    getClients(): Observable<Client[]> {
        return this.http.get<Client[]>(this.clientsUrl);
    }

    syncFromMikrotik(): Observable<SyncMikrotikSummary> {
        return this.http.post<SyncMikrotikSummary>(`${this.clientsUrl}/sync-mikrotik`, {});
    }

    createClient(client: Client): Observable<Client> {
        return this.http.post<Client>(this.clientsUrl, client);
    }

    updateClient(id: number, client: Partial<Client>): Observable<Client> {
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

    desactiverClient(clientId: number): Observable<any> {
        return this.http.post(`${this.clientsUrl}/${clientId}/desactiver`, {});
    }

    activerClient(clientId: number): Observable<any> {
        return this.http.post(`${this.clientsUrl}/${clientId}/activer`, {});
    }

    renouvelerAbonnement30Jours(abonnementId: number): Observable<any> {
        return this.http.post(`${this.abonnementsUrl}/${abonnementId}/renew`, {});
    }

    getUserProfiles(): Observable<any[]> {
        return this.http.get<any[]>(`${this.clientsUrl}/profiles`);
    }
}