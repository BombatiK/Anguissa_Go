import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, Subscription, catchError, concatMap, finalize, forkJoin, of, tap, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ClientAbonnementService } from '../../services/client-abonnement.service';

export type VueFinanceType = 'partenaires' | 'etat-mensuel';

export interface PackageTarif {
  id?: number;
  profilOffre: string;
  montantFcfa: number;
}

export interface Prestataire {
  id?: number;
  nom: string;
  telephone?: string;
  pourcentageCommission: number;
  actif?: boolean;
}

export interface ResumePrestataireMensuel {
  prestataireId: number;
  prestataireNom: string;
  tauxCommission: number;
  nbRenouvellements: number;
  montantBrutFcfa: number;
  partPrestataireFcfa: number;
  montantVerseFcfa?: number;
  resteAPayerFcfa?: number;
  partPromoteurFcfa: number;
}

export interface MouvementFinanceMensuel {
  id: number | string;
  moisComptable: string;
  clientNom: string;
  profilOffre: string;
  sourceType: 'PROMOTEUR' | 'PRESTATAIRE' | 'TRANSIT' | 'CREATION_CLIENT';
  typeMouvement?: string;
  origineLibelle?: string;
  beneficiaireNom?: string;
  prestataireId?: number | null;
  prestataireNom?: string;
  tauxCommission: number;
  montantBrutFcfa: number;
  partPrestataireFcfa: number;
  partPromoteurFcfa: number;
  dateOperation: string;
}

export type TypeTransitPartenaire = 'VERSEMENT' | 'AVANCE';

export interface TransitPartenaireHistorique {
  id?: number;
  moisComptable: string;
  prestataireId: number;
  prestataireNom: string;
  typeMouvement: TypeTransitPartenaire;
  montant: number;
  montantAvant?: number | null;
  montantApres?: number | null;
  motif?: string;
  auteur?: string;
  dateOperation: string;
}

export interface AjustementDraft {
  typeMouvement: TypeTransitPartenaire;
  montant: number | string | null;
  motif: string;
}

export interface ResumeMensuelFinance {
  moisComptable: string;
  devise: string;
  nbRenouvellements: number;
  montantBrutTotalFcfa: number;
  partPromoteurTotalFcfa: number;
  partPrestatairesTotalFcfa: number;
  parPrestataire: ResumePrestataireMensuel[];
  mouvements?: MouvementFinanceMensuel[];
  transits?: TransitPartenaireHistorique[];
}

@Component({
  selector: 'app-finance-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './finance-dashboard.component.html',
  styleUrls: ['./finance-dashboard.component.scss'],
})
export class FinanceDashboardComponent implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly route = inject(ActivatedRoute);
  private readonly clientAbonnementService = inject(ClientAbonnementService);
  private readonly baseUrl = `${environment.apiUrl}/finance`;
  private readonly refreshTrigger$ = new Subject<void>();
  private routeSub: Subscription | null = null;
  private refreshSub: Subscription | null = null;
  private chargementSub: Subscription | null = null;
  private notificationTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private vueRouteInitialisee = false;

  private readonly onVisibilityChange = (): void => {
    if (document.visibilityState === 'visible') {
      this.declencherActualisationResume();
    }
  };

  private readonly onWindowFocus = (): void => {
    this.declencherActualisationResume();
  };

  private readonly onFinanceRefreshEvent = (): void => {
    this.declencherActualisationResume();
  };

  vueActive: VueFinanceType = 'partenaires';

  moisSelectionne = new Date().toISOString().slice(0, 7);
  resume: ResumeMensuelFinance | null = null;
  partPromoteurAfficheFcfa = 0;
  totalOperationsAffiche = 0;
  montantBrutAfficheFcfa = 0;
  mouvements: MouvementFinanceMensuel[] = [];
  filtreBeneficiaireJournal: string = 'TOUS';
  pageMouvements = 0;
  taillePageMouvements = 200;
  totalMouvements = 0;
  totalPagesMouvements = 0;
  chargementMouvements = false;
  tarifs: PackageTarif[] = [];
  prestataires: Prestataire[] = [];
  historiqueTransits: TransitPartenaireHistorique[] = [];
  prestataireFiltreHistoriqueId: number | null = null;
  savingTransitPrestataireId: number | null = null;
  savingPourcentageId: number | null = null;
  chargementEnCours = false;

  private readonly ajustementsDrafts = new Map<number, AjustementDraft>();
  private apercuPartenaires: ResumePrestataireMensuel[] = [];
  private mouvementsBrutsMois: MouvementFinanceMensuel[] = [];
  private tousMouvementsMois: MouvementFinanceMensuel[] = [];

  nouveauPrestataire: Prestataire = {
    nom: '',
    telephone: '',
    pourcentageCommission: 20,
    actif: true,
  };
  message = '';
  isError = false;
  notificationVisible = false;
  notificationDurationMs = 5000;
  notificationKey = 0;

  ngOnInit(): void {
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('focus', this.onWindowFocus);
    window.addEventListener('finance:refresh', this.onFinanceRefreshEvent);

    this.routeSub = this.route.queryParamMap.subscribe((params) => {
      const vuePrecedente = this.vueActive;
      const qVue = params.get('vue');
      const dataVue = this.route.snapshot.data['vue'] as VueFinanceType | undefined;

      if (qVue === 'partenaires' || qVue === 'etat-mensuel') {
        this.vueActive = qVue;
      } else if (dataVue === 'partenaires' || dataVue === 'etat-mensuel') {
        this.vueActive = dataVue;
      } else if (this.router.url.includes('/etat-mensuel')) {
        this.vueActive = 'etat-mensuel';
      } else {
        this.vueActive = 'partenaires';
      }

      if (this.vueRouteInitialisee && this.vueActive !== vuePrecedente) {
        if (this.vueActive === 'etat-mensuel') {
          this.chargerMouvements(0);
        } else {
          this.annulerChargementMouvements();
        }
      }
      this.vueRouteInitialisee = true;
    });

    this.refreshSub = this.refreshTrigger$.subscribe(() => {
      this.chargerTout();
    });

    this.chargerTout();
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('focus', this.onWindowFocus);
    window.removeEventListener('finance:refresh', this.onFinanceRefreshEvent);
    this.routeSub?.unsubscribe();
    this.refreshSub?.unsubscribe();
    this.chargementSub?.unsubscribe();
    this.refreshTrigger$.complete();
    if (this.notificationTimeoutId) {
      clearTimeout(this.notificationTimeoutId);
    }
  }

  fmt(valeur: number | string | null | undefined): string {
    const num = Math.round(Number(valeur ?? 0));
    if (Number.isNaN(num)) {
      return '0';
    }
    const signe = num < 0 ? '-' : '';
    const absolu = Math.abs(num).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${signe}${absolu}`;
  }

  declencherActualisationResume(): void {
    this.refreshTrigger$.next();
  }

  basculerVue(vue: VueFinanceType): void {
    this.vueActive = vue;
    const cible = vue === 'partenaires' ? '/partenariat' : '/finance/etat-mensuel';
    this.router.navigate([cible], { queryParams: { vue } });
  }

  retourDashboardPrecedent(): void {
    if (window.history.length > 1) {
      this.location.back();
    } else {
      this.router.navigate(['/staff/dashboard']);
    }
  }

  /**
   * Montant maximal que le promoteur peut avancer au prestataire = ce qu'il lui doit actuellement.
   * Les versements venant du prestataire n'ont aucune limite supérieure.
   */
  getMontantMaxAvancePromoteur(p: ResumePrestataireMensuel): number {
    return Math.max(0, Number(p.partPrestataireFcfa ?? 0));
  }

  getResteAPayer(p: ResumePrestataireMensuel): number {
    return Number(p.partPrestataireFcfa ?? 0);
  }

  private determinerBeneficiaire(m: MouvementFinanceMensuel): string {
    if (m.sourceType === 'TRANSIT') {
      return (m.prestataireNom ?? '').trim() || 'Promoteur';
    }
    if (
      m.sourceType === 'PRESTATAIRE' ||
      (m.prestataireId != null && Number(m.prestataireId) > 0)
    ) {
      const nom = (m.prestataireNom ?? '').trim();
      if (nom && nom.toLowerCase() !== 'promoteur') {
        return nom;
      }
    }
    return 'Promoteur';
  }

  private determinerOrigineLibelle(m: MouvementFinanceMensuel): string {
    if (m.origineLibelle && m.origineLibelle.trim()) {
      return m.origineLibelle.trim();
    }
    if (m.typeMouvement && m.typeMouvement.trim()) {
      return m.typeMouvement.trim();
    }
    if (m.sourceType === 'CREATION_CLIENT') {
      return 'Création nouveau client';
    }
    if (m.sourceType === 'TRANSIT') {
      return 'Transaction effectuée';
    }
    return 'Renouvellement Abo';
  }

  private enrichirMouvement(m: MouvementFinanceMensuel): MouvementFinanceMensuel {
    return {
      ...m,
      beneficiaireNom: this.determinerBeneficiaire(m),
      origineLibelle: this.determinerOrigineLibelle(m),
    };
  }

  private normaliserLignePrestataire(p: ResumePrestataireMensuel): ResumePrestataireMensuel {
    const partDue = Number(p.partPrestataireFcfa ?? 0);
    const dejaVerse = Number(p.montantVerseFcfa ?? 0);
    return {
      ...p,
      prestataireId: Number(p.prestataireId),
      prestataireNom: p.prestataireNom ?? '',
      tauxCommission: Number(p.tauxCommission ?? 0),
      nbRenouvellements: Number(p.nbRenouvellements ?? 0),
      montantBrutFcfa: Number(p.montantBrutFcfa ?? 0),
      partPrestataireFcfa: partDue,
      montantVerseFcfa: dejaVerse,
      resteAPayerFcfa: partDue,
      partPromoteurFcfa: Number(p.partPromoteurFcfa ?? 0),
    };
  }

  getApercuPartenaires(): ResumePrestataireMensuel[] {
    return this.apercuPartenaires;
  }

  getOptionsBeneficiairesJournal(): string[] {
    const beneficiaires = new Set<string>(['Promoteur']);
    for (const pr of this.prestataires) {
      if (pr.nom && pr.nom.trim()) {
        beneficiaires.add(pr.nom.trim());
      }
    }
    for (const m of this.tousMouvementsMois) {
      const b = (m.beneficiaireNom ?? this.determinerBeneficiaire(m)).trim();
      if (b) {
        beneficiaires.add(b);
      }
    }
    return Array.from(beneficiaires).sort((a, b) => {
      if (a === 'Promoteur') return -1;
      if (b === 'Promoteur') return 1;
      return a.localeCompare(b, 'fr');
    });
  }

  appliquerFiltreJournal(): void {
    this.chargerMouvements(0);
  }

  private getMouvementsFiltresJournal(): MouvementFinanceMensuel[] {
    if (!this.filtreBeneficiaireJournal || this.filtreBeneficiaireJournal === 'TOUS') {
      return this.tousMouvementsMois;
    }
    const cible = this.filtreBeneficiaireJournal.trim().toLowerCase();
    return this.tousMouvementsMois.filter((m) => {
      const beneficiaire = (m.beneficiaireNom ?? this.determinerBeneficiaire(m)).trim().toLowerCase();
      return beneficiaire === cible;
    });
  }

  private reconstruireVueMensuelle(): void {
    const resumeMap = new Map<number, ResumePrestataireMensuel>();
    const tauxParId = new Map<number, number>();

    for (const pr of this.prestataires) {
      const prId = Number(pr.id ?? 0);
      if (prId <= 0) {
        continue;
      }
      const taux = Number(pr.pourcentageCommission ?? 0);
      tauxParId.set(prId, taux);
      resumeMap.set(prId, {
        prestataireId: prId,
        prestataireNom: pr.nom,
        tauxCommission: taux,
        nbRenouvellements: 0,
        montantBrutFcfa: 0,
        partPrestataireFcfa: 0,
        montantVerseFcfa: 0,
        resteAPayerFcfa: 0,
        partPromoteurFcfa: 0,
      });
    }

    for (const p of this.resume?.parPrestataire ?? []) {
      const normalise = this.normaliserLignePrestataire(p);
      if (normalise.prestataireId <= 0) {
        continue;
      }
      const tauxPersist = tauxParId.has(normalise.prestataireId)
        ? tauxParId.get(normalise.prestataireId)!
        : normalise.tauxCommission;

      resumeMap.set(normalise.prestataireId, {
        ...normalise,
        tauxCommission: tauxPersist,
        resteAPayerFcfa: normalise.partPrestataireFcfa,
      });
    }

    const transitsMois = this.historiqueTransits.filter(
      (h) => !h.moisComptable || h.moisComptable === this.moisSelectionne
    );

    this.apercuPartenaires = Array.from(resumeMap.values()).map((l) =>
      this.normaliserLignePrestataire(l)
    );
    this.partPromoteurAfficheFcfa = Number(this.resume?.partPromoteurTotalFcfa ?? 0);
    this.montantBrutAfficheFcfa = Number(this.resume?.montantBrutTotalFcfa ?? 0);

    const lignesTransit: MouvementFinanceMensuel[] = transitsMois.map((tr, idx) => {
      const montantAbs = Math.abs(Number(tr.montant ?? 0));
      const estVersement = tr.typeMouvement === 'VERSEMENT';
      const detailAction = estVersement ? 'Versement' : 'Avance';
      const origineDetail = tr.motif
        ? `Transaction effectuée (${detailAction} — ${tr.motif})`
        : `Transaction effectuée (${detailAction})`;

      return this.enrichirMouvement({
        id: tr.id ? `transit-${tr.id}` : `transit-${tr.dateOperation}-${idx}`,
        moisComptable: tr.moisComptable || this.moisSelectionne,
        clientNom: tr.motif
          ? `${this.getLibelleTypeTransit(tr.typeMouvement)} : ${tr.motif}`
          : this.getLibelleTypeTransit(tr.typeMouvement),
        profilOffre: detailAction,
        sourceType: 'TRANSIT',
        typeMouvement: tr.typeMouvement,
        origineLibelle: origineDetail,
        beneficiaireNom: tr.prestataireNom || 'Promoteur',
        prestataireId: tr.prestataireId,
        prestataireNom: tr.prestataireNom,
        tauxCommission: 0,
        montantBrutFcfa: montantAbs,
        partPrestataireFcfa: estVersement ? -montantAbs : montantAbs,
        partPromoteurFcfa: estVersement ? montantAbs : -montantAbs,
        dateOperation: tr.dateOperation,
      });
    });

    const idsTransit = new Set(lignesTransit.map((l) => String(l.id)));
    const brutsEnrichis = this.mouvementsBrutsMois
      .filter((m) => !idsTransit.has(String(m.id)))
      .map((m) => this.enrichirMouvement(m));

    this.tousMouvementsMois = [...brutsEnrichis, ...lignesTransit].sort((a, b) => {
      const ta = new Date(a.dateOperation || 0).getTime();
      const tb = new Date(b.dateOperation || 0).getTime();
      return tb - ta;
    });

    this.totalOperationsAffiche = Math.max(
      Number(this.resume?.nbRenouvellements ?? 0),
      this.tousMouvementsMois.length
    );

    this.chargerMouvements(this.pageMouvements);
  }

  trackByPrestataireId(_: number, prestataire: ResumePrestataireMensuel): number {
    return prestataire.prestataireId;
  }

  trackByPrestataireEntityId(_: number, prestataire: Prestataire): number | undefined {
    return prestataire.id;
  }

  trackByMouvementId(_: number, mouvement: MouvementFinanceMensuel): number | string {
    return mouvement.id;
  }

  getTotalPartDuePartenaires(): number {
    return this.getApercuPartenaires().reduce(
      (acc, p) => acc + Number(p.partPrestataireFcfa ?? 0),
      0
    );
  }

  getTotalDejaVersePartenaires(): number {
    return this.getApercuPartenaires().reduce(
      (acc, p) => acc + Number(p.montantVerseFcfa ?? 0),
      0
    );
  }

  getTotalResteAPayerPartenaires(): number {
    return this.getApercuPartenaires().reduce(
      (acc, p) => acc + this.getResteAPayer(p),
      0
    );
  }

  chargerTout(): void {
    this.chargementSub?.unsubscribe();
    this.chargementEnCours = true;

    this.chargementSub = forkJoin({
      resume: this.requeteResumeMensuel(),
      tarifs: this.requeteTarifs(),
      prestataires: this.requetePrestataires(),
      transits: this.requeteHistoriqueTransits(),
      pageMvt: this.requetePageMouvements(0),
    })
      .pipe(
        finalize(() => {
          this.chargementEnCours = false;
        })
      )
      .subscribe(() => {
        this.reconstruireVueMensuelle();
      });
  }

  private requetePageMouvements(page: number) {
    return this.http
      .get<{ content?: MouvementFinanceMensuel[] } | MouvementFinanceMensuel[]>(
        `${this.baseUrl}/mouvements`,
        {
          params: {
            mois: this.moisSelectionne,
            page: String(page),
            size: String(this.taillePageMouvements),
          },
        }
      )
      .pipe(
        timeout(6000),
        tap((res) => {
          const items = Array.isArray(res)
            ? res
            : Array.isArray(res?.content)
            ? res.content
            : [];
          if (items.length > 0) {
            const existants = new Map<string, MouvementFinanceMensuel>();
            for (const m of this.mouvementsBrutsMois) {
              existants.set(String(m.id), m);
            }
            for (const m of items) {
              existants.set(String(m.id), m);
            }
            this.mouvementsBrutsMois = Array.from(existants.values());
            this.reconstruireVueMensuelle();
          }
        }),
        catchError(() => of(null))
      );
  }

  private requeteResumeMensuel() {
    return this.http
      .get<ResumeMensuelFinance>(`${this.baseUrl}/mensuel`, {
        params: { mois: this.moisSelectionne },
      })
      .pipe(
        timeout(6000),
        tap((data) => {
          if (!data) {
            return;
          }
          const lignesNormalisees = (data.parPrestataire ?? []).map((p) =>
            this.normaliserLignePrestataire(p)
          );
          const totalDue = lignesNormalisees.reduce(
            (acc, item) => acc + Number(item.partPrestataireFcfa ?? 0),
            0
          );

          this.resume = {
            ...data,
            moisComptable: data.moisComptable || this.moisSelectionne,
            partPrestatairesTotalFcfa:
              typeof data.partPrestatairesTotalFcfa === 'number'
                ? Number(data.partPrestatairesTotalFcfa)
                : totalDue,
            parPrestataire: lignesNormalisees,
          };
          if (Array.isArray(data.mouvements)) {
            this.mouvementsBrutsMois = [...data.mouvements];
          }
          if (Array.isArray(data.transits)) {
            this.historiqueTransits = [...data.transits];
          }
          this.reconstruireVueMensuelle();
        }),
        catchError((err) => {
          console.error('[Finance] Erreur GET /finance/mensuel:', err);
          this.notifier('Impossible de charger le résumé mensuel.', true);
          return of(null);
        })
      );
  }

  private requetePrestataires() {
    return this.http.get<Prestataire[]>(`${this.baseUrl}/prestataires`).pipe(
      timeout(6000),
      tap((data) => {
        this.prestataires = Array.isArray(data)
          ? data.map((pr) => ({
              ...pr,
              pourcentageCommission: Number(pr.pourcentageCommission ?? 0),
            }))
          : [];
        this.reconstruireVueMensuelle();
      }),
      catchError((err) => {
        console.error('[Finance] Erreur GET /finance/prestataires:', err);
        return of([] as Prestataire[]);
      })
    );
  }

  private requeteTarifs() {
    return this.http.get<PackageTarif[]>(`${this.baseUrl}/tarifs`).pipe(
      timeout(6000),
      tap((tarifsExistants) => {
        const existantsMap = new Map<string, PackageTarif>();
        for (const t of tarifsExistants ?? []) {
          if (t?.profilOffre) {
            existantsMap.set(t.profilOffre.trim().toLowerCase(), {
              id: t.id,
              profilOffre: t.profilOffre.trim(),
              montantFcfa: Number(t.montantFcfa ?? 0),
            });
          }
        }
        this.tarifs = Array.from(existantsMap.values());
      }),
      catchError((err) => {
        console.error('[Finance] Erreur GET /finance/tarifs:', err);
        return of([] as PackageTarif[]);
      })
    );
  }

  private requeteHistoriqueTransits() {
    return this.http
      .get<TransitPartenaireHistorique[]>(`${this.baseUrl}/transits`, {
        params: { mois: this.moisSelectionne },
      })
      .pipe(
        timeout(6000),
        tap((liste) => {
          if (Array.isArray(liste)) {
            this.historiqueTransits = [...liste];
            this.reconstruireVueMensuelle();
          }
        }),
        catchError((err) => {
          console.error('[Finance] Erreur GET /finance/transits:', err);
          return of([] as TransitPartenaireHistorique[]);
        })
      );
  }

  chargerResumeMensuel(): void {
    this.chargerTout();
  }

  chargerHistoriqueTransits(): void {
    this.requeteHistoriqueTransits().subscribe();
  }

  chargerMouvements(page: number): void {
    this.chargementMouvements = true;
    const listeFiltree = this.getMouvementsFiltresJournal();
    const pageCible = Math.max(0, page);
    const totalElements = listeFiltree.length;
    const totalPages = Math.max(1, Math.ceil(totalElements / this.taillePageMouvements));
    const pageValide = Math.min(pageCible, totalPages - 1);
    const debut = pageValide * this.taillePageMouvements;
    const fin = debut + this.taillePageMouvements;

    this.mouvements = listeFiltree.slice(debut, fin);
    this.pageMouvements = pageValide;
    this.totalMouvements = totalElements;
    this.totalPagesMouvements = totalElements === 0 ? 0 : totalPages;
    this.chargementMouvements = false;
  }

  private annulerChargementMouvements(): void {
    this.mouvements = [];
    this.pageMouvements = 0;
    this.totalMouvements = 0;
    this.totalPagesMouvements = 0;
    this.chargementMouvements = false;
  }

  chargerTarifs(): void {
    this.requeteTarifs()
      .pipe(
        concatMap(() =>
          this.clientAbonnementService.getUserProfiles().pipe(
            timeout(5000),
            catchError(() => of([] as string[]))
          )
        )
      )
      .subscribe((profils) => {
        if (!Array.isArray(profils) || profils.length === 0) {
          return;
        }
        const existantsMap = new Map<string, PackageTarif>();
        for (const t of this.tarifs) {
          existantsMap.set(t.profilOffre.trim().toLowerCase(), t);
        }
        const vus = new Set<string>();
        const fusionnes: PackageTarif[] = [];

        for (const rawProfil of profils) {
          const profil = String(rawProfil ?? '').trim();
          if (!profil) {
            continue;
          }
          const key = profil.toLowerCase();
          if (vus.has(key)) {
            continue;
          }
          vus.add(key);

          const existant = existantsMap.get(key);
          fusionnes.push({
            id: existant?.id,
            profilOffre: existant?.profilOffre ?? profil,
            montantFcfa: Number(existant?.montantFcfa ?? 0),
          });
        }

        for (const [key, existant] of existantsMap.entries()) {
          if (!vus.has(key)) {
            vus.add(key);
            fusionnes.push(existant);
          }
        }

        this.tarifs = fusionnes;
      });
  }

  chargerPrestataires(): void {
    this.requetePrestataires().subscribe();
  }

  sauvegarderTarif(tarif: PackageTarif): void {
    this.http
      .put<PackageTarif>(`${this.baseUrl}/tarifs`, tarif)
      .pipe(
        timeout(6000),
        catchError(() => {
          this.notifier('Erreur lors de la mise à jour du tarif.', true);
          return of(null);
        })
      )
      .subscribe((res) => {
        if (!res) {
          return;
        }
        this.notifier(`Tarif ${tarif.profilOffre} mis à jour (${this.fmt(tarif.montantFcfa)} FCFA).`, false);
        this.requeteTarifs().subscribe();
      });
  }

  creerPrestataire(): void {
    if (!this.nouveauPrestataire.nom.trim()) {
      return;
    }
    this.http
      .post<Prestataire>(`${this.baseUrl}/prestataires`, this.nouveauPrestataire)
      .pipe(
        timeout(6000),
        catchError(() => {
          this.notifier("Erreur lors de l'ajout du prestataire.", true);
          return of(null);
        })
      )
      .subscribe((res) => {
        if (!res) {
          return;
        }
        this.nouveauPrestataire = {
          nom: '',
          telephone: '',
          pourcentageCommission: 20,
          actif: true,
        };
        this.notifier('Prestataire ajouté.', false);
        this.chargerTout();
      });
  }

  mettreAJourPourcentageLigne(prestataireId: number, nouveauPourcentage: number | string): void {
    const pr = this.prestataires.find((item) => Number(item.id) === Number(prestataireId));
    if (!pr) {
      return;
    }
    const pct = Number(String(nouveauPourcentage ?? '').replace(',', '.').trim());
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      this.notifier('Le pourcentage doit être compris entre 0 et 100 %.', true);
      return;
    }
    pr.pourcentageCommission = pct;
    this.mettreAJourPrestataire(pr);
  }

  mettreAJourPrestataire(pr: Prestataire): void {
    if (!pr.id) {
      return;
    }
    const pct = Number(pr.pourcentageCommission);
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      this.notifier('Le pourcentage doit être compris entre 0 et 100 %.', true);
      return;
    }
    this.savingPourcentageId = pr.id;
    this.http
      .put<Prestataire>(`${this.baseUrl}/prestataires/${pr.id}`, {
        ...pr,
        pourcentageCommission: pct,
      })
      .pipe(
        timeout(6000),
        catchError(() => {
          this.notifier('Erreur lors de la mise à jour du pourcentage.', true);
          return of(null);
        }),
        finalize(() => {
          this.savingPourcentageId = null;
        })
      )
      .subscribe((res) => {
        if (!res) {
          return;
        }
        this.notifier(
          `Commission de ${pr.nom} enregistrée en base (${pct} %).`,
          false
        );
        this.chargerTout();
      });
  }

  getAjustementDraft(prestataireId: number): AjustementDraft {
    let draft = this.ajustementsDrafts.get(prestataireId);
    if (!draft) {
      draft = {
        typeMouvement: 'VERSEMENT',
        montant: null,
        motif: '',
      };
      this.ajustementsDrafts.set(prestataireId, draft);
    }
    return draft;
  }

  enregistrerTransitPartenaire(p: ResumePrestataireMensuel): void {
    const draft = this.getAjustementDraft(p.prestataireId);
    const rawMontant =
      typeof draft.montant === 'string' ? draft.montant.replace(',', '.').trim() : draft.montant;
    const valeurSaisie = rawMontant === '' || rawMontant === null ? NaN : Number(rawMontant);

    if (!valeurSaisie || Number.isNaN(valeurSaisie) || valeurSaisie <= 0) {
      this.notifier('Veuillez saisir un montant strictement positif.', true);
      return;
    }

    // Aucune limite haute sur les entrées d'argent venant du prestataire (VERSEMENT).
    // Seule l'avance du promoteur est limitée au maximum à ce qu'il doit au prestataire.
    if (draft.typeMouvement === 'AVANCE') {
      const maxAvance = this.getMontantMaxAvancePromoteur(p);
      if (valeurSaisie > maxAvance) {
        this.notifier(
          `Avance refusée : ${this.fmt(valeurSaisie)} FCFA dépasse le montant dû à ${p.prestataireNom} (${this.fmt(maxAvance)} FCFA).`,
          true
        );
        return;
      }
    }

    const motifClean = draft.motif.trim();
    if (!motifClean) {
      this.notifier(
        'Veuillez renseigner un motif ou une référence de transaction pour la traçabilité.',
        true
      );
      return;
    }

    const payload: TransitPartenaireHistorique = {
      moisComptable: this.moisSelectionne,
      prestataireId: p.prestataireId,
      prestataireNom: p.prestataireNom,
      typeMouvement: draft.typeMouvement,
      montant: valeurSaisie,
      motif: motifClean,
      auteur: 'Staff / Admin',
      dateOperation: new Date().toISOString(),
    };

    this.savingTransitPrestataireId = p.prestataireId;

    this.http
      .post<TransitPartenaireHistorique>(`${this.baseUrl}/transits`, payload)
      .pipe(
        timeout(6000),
        catchError((err) => {
          const msgServeur = err?.error?.message || err?.error?.error;
          this.notifier(
            msgServeur || "Échec d'enregistrement côté serveur (vérifiez POST /api/finance/transits).",
            true
          );
          return of(null);
        }),
        finalize(() => {
          this.savingTransitPrestataireId = null;
        })
      )
      .subscribe((saved) => {
        if (!saved) {
          return;
        }

        this.ajustementsDrafts.set(p.prestataireId, {
          typeMouvement: 'VERSEMENT',
          montant: null,
          motif: '',
        });

        this.notifier(
          `${this.getLibelleTypeTransit(draft.typeMouvement)} de ${this.fmt(valeurSaisie)} FCFA enregistré pour ${p.prestataireNom}.`,
          false
        );

        this.chargerTout();
      });
  }

  selectionnerPrestataireHistorique(prestataireId: number | null): void {
    this.prestataireFiltreHistoriqueId = prestataireId;
  }

  getHistoriqueFiltre(): TransitPartenaireHistorique[] {
    const parMois = this.historiqueTransits.filter(
      (h) => !h.moisComptable || h.moisComptable === this.moisSelectionne
    );
    if (this.prestataireFiltreHistoriqueId === null) {
      return parMois;
    }
    return parMois.filter((h) => Number(h.prestataireId) === Number(this.prestataireFiltreHistoriqueId));
  }

  getNomPrestataire(prestataireId: number): string {
    const fromResume = this.resume?.parPrestataire.find(
      (p) => Number(p.prestataireId) === Number(prestataireId)
    );
    if (fromResume) {
      return fromResume.prestataireNom;
    }
    const fromList = this.prestataires.find((p) => Number(p.id) === Number(prestataireId));
    return fromList?.nom ?? `Prestataire #${prestataireId}`;
  }

  getLibelleTypeTransit(type: TypeTransitPartenaire | string): string {
    switch (type) {
      case 'VERSEMENT':
      case 'VERSEMENT_ANTICIPE':
        return 'Versement (Prestataire → Promoteur)';
      case 'AVANCE':
        return 'Avance (Promoteur → Prestataire)';
      default:
        return type;
    }
  }

  private notifier(msg: string, error: boolean): void {
    this.message = msg;
    this.isError = error;
    this.notificationVisible = true;
    this.notificationKey++;

    if (this.notificationTimeoutId) {
      clearTimeout(this.notificationTimeoutId);
    }

    this.notificationTimeoutId = setTimeout(() => {
      this.fermerNotification();
    }, this.notificationDurationMs);
  }

  fermerNotification(): void {
    this.notificationVisible = false;
    this.message = '';
    if (this.notificationTimeoutId) {
      clearTimeout(this.notificationTimeoutId);
      this.notificationTimeoutId = null;
    }
  }
}