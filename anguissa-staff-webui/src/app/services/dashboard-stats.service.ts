import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface BackendDashboardStats {
  abonnesActifs?: number | string;
  abonnesActifsEvolution?: string;
  abonnesActifsPositif?: boolean;

  sessionsHotspot?: number | string;
  sessionsHotspotEvolution?: string;
  sessionsHotspotPositif?: boolean;

  bandePassanteStarlink?: number | string;
  bandePassanteEvolution?: string;
  bandePassantePositif?: boolean;

  revenusDuJour?: number | string;
  revenusDuJourEvolution?: string;
  revenusDuJourPositif?: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class DashboardStatsService {
  private readonly http = inject(HttpClient);
  private readonly statsUrl = `${environment.apiUrl}/dashboard/stats`;

  getStats(): Observable<BackendDashboardStats> {
    return this.http.get<BackendDashboardStats>(this.statsUrl);
  }
}