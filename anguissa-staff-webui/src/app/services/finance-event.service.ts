import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

export interface MaterielClientPayload {
  designation: string;
  quantite: number;
  prixUnitaire: number;
}

export interface ClientCreationFinanceContext {
  sourceType?: 'PROMOTEUR' | 'PRESTATAIRE' | string | null;
  prestataireId?: number | null;
  detteMaterielle?: number | null;
  materiels?: MaterielClientPayload[] | null;
}

@Injectable({
  providedIn: 'root',
})
export class FinanceEventService {
  private readonly materielRefreshSubject = new Subject<void>();
  private readonly financeRefreshSubject = new Subject<void>();

  readonly materielRefresh$ = this.materielRefreshSubject.asObservable();
  readonly financeRefresh$ = this.financeRefreshSubject.asObservable();

  emitMaterielRefresh(): void {
    this.materielRefreshSubject.next();
    window.dispatchEvent(new Event('finance:materiel-refresh'));
  }

  emitFinanceRefresh(): void {
    this.financeRefreshSubject.next();
    window.dispatchEvent(new Event('finance:refresh'));
  }

  notifyClientCreated(ctx: ClientCreationFinanceContext | null | undefined): void {
    if (!ctx) {
      return;
    }

    const aDuMateriel =
      (Array.isArray(ctx.materiels) && ctx.materiels.length > 0) ||
      Number(ctx.detteMaterielle ?? 0) > 0;

    if (aDuMateriel) {
      this.emitMaterielRefresh();
    }

    if (String(ctx.sourceType ?? '').toUpperCase() === 'PRESTATAIRE' && ctx.prestataireId) {
      this.emitFinanceRefresh();
    }
  }
}