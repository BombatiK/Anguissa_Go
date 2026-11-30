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
  id: number;
  moisComptable: string;
  clientNom: string;
  profilOffre: string;
  sourceType: 'PROMOTEUR' | 'PRESTATAIRE';
  prestataireNom?: string;
  tauxCommission: number;
  montantBrutFcfa: number;
  partPrestataireFcfa: number;
  partPromoteurFcfa: number;
  dateOperation: string;
}

export type TypeTransitPartenaire =
  | 'VERSEMENT_ANTICIPE'
  | 'AJUSTEMENT_HAUSSE'
  | 'AJUSTEMENT_BAISSE';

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
  montant: number | null;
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

  vueActive: VueFinanceType = 'partenaires';

  moisSelectionne = new Date().toISOString().slice(0, 7);
  resume: ResumeMensuelFinance | null = null;
  mouvements: MouvementFinanceMensuel[] = [];
  pageMouvements = 0;
  taillePageMouvements = 100;
  totalMouvements = 0;
  totalPagesMouvements = 0;
  chargementMouvements = false;
  tarifs: PackageTarif[] = [];
  prestataires: Prestataire[] = [];
  historiqueTransits: TransitPartenaireHistorique[] = [];
  prestataireFiltreHistoriqueId: number | null = null;
  savingTransitPrestataireId: number | null = null;
  chargementEnCours = false;

  private readonly ajustementsDrafts = new Map<number, AjustementDraft>();
  private apercuPartenaires: ResumePrestataireMensuel[] = [];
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
    this.routeSub?.unsubscribe();
    this.refreshSub?.unsubscribe();
    this.chargementSub?.unsubscribe();
    this.refreshTrigger$.complete();
    if (this.notificationTimeoutId) {
      clearTimeout(this.notificationTimeoutId);
    }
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

  private normaliserLignePrestataire(p: ResumePrestataireMensuel): ResumePrestataireMensuel {
    const partDue = Number(p.partPrestataireFcfa ?? 0);
    const dejaVerse = Number(p.montantVerseFcfa ?? 0);
    const reste = partDue - dejaVerse;
    return {
      ...p,
      prestataireId: Number(p.prestataireId),
      tauxCommission: Number(p.tauxCommission ?? 0),
      nbRenouvellements: Number(p.nbRenouvellements ?? 0),
      montantBrutFcfa: Number(p.montantBrutFcfa ?? 0),
      partPrestataireFcfa: partDue,
      montantVerseFcfa: dejaVerse,
      resteAPayerFcfa: reste,
      partPromoteurFcfa: Number(p.partPromoteurFcfa ?? 0),
    };
  }

  getApercuPartenaires(): ResumePrestataireMensuel[] {
    return this.apercuPartenaires;
  }

  private reconstruireApercuPartenaires(): void {
    const resumeMap = new Map<number, ResumePrestataireMensuel>();
    for (const p of this.resume?.parPrestataire ?? []) {
      const normalise = this.normaliserLignePrestataire(p);
      resumeMap.set(normalise.prestataireId, normalise);
    }

    for (const pr of this.prestataires) {
      if (pr.id && !resumeMap.has(pr.id)) {
        resumeMap.set(pr.id, {
          prestataireId: pr.id,
          prestataireNom: pr.nom,
          tauxCommission: Number(pr.pourcentageCommission ?? 0),
          nbRenouvellements: 0,
          montantBrutFcfa: 0,
          partPrestataireFcfa: 0,
          montantVerseFcfa: 0,
          resteAPayerFcfa: 0,
          partPromoteurFcfa: 0,
        });
      }
    }

    this.apercuPartenaires = Array.from(resumeMap.values());
  }

  trackByPrestataireId(_: number, prestataire: ResumePrestataireMensuel): number {
    return prestataire.prestataireId;
  }

  trackByMouvementId(_: number, mouvement: MouvementFinanceMensuel): number {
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
    })
      .pipe(
        finalize(() => {
          this.chargementEnCours = false;
        })
      )
      .subscribe(() => {
        if (this.vueActive === 'etat-mensuel') {
          this.chargerMouvements(0);
        }
      });
  }

  private requeteResumeMensuel() {
    return this.http
      .get<ResumeMensuelFinance>(`${this.baseUrl}/mensuel`, {
        params: { mois: this.moisSelectionne },
      })
      .pipe(
        timeout(6000),
        tap((data) => {
          console.log('[Finance] /mensuel reçu:', data);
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
          this.tousMouvementsMois = Array.isArray(data.mouvements) ? data.mouvements : [];
          this.historiqueTransits = Array.isArray(data.transits) ? data.transits : [];
          this.reconstruireApercuPartenaires();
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
        console.log('[Finance] /prestataires reçu:', data);
        this.prestataires = Array.isArray(data) ? data : [];
        this.reconstruireApercuPartenaires();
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
        console.log('[Finance] /tarifs reçu:', tarifsExistants);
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
          console.log('[Finance] /transits reçu:', liste);
          this.historiqueTransits = Array.isArray(liste) ? liste : [];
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
    const pageCible = Math.max(0, page);
    const totalElements = this.tousMouvementsMois.length;
    const totalPages = Math.max(1, Math.ceil(totalElements / this.taillePageMouvements));
    const pageValide = Math.min(pageCible, totalPages - 1);
    const debut = pageValide * this.taillePageMouvements;
    const fin = debut + this.taillePageMouvements;

    this.mouvements = this.tousMouvementsMois.slice(debut, fin);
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
        this.notifier(`Tarif ${tarif.profilOffre} mis à jour (${tarif.montantFcfa} FCFA).`, false);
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

  mettreAJourPrestataire(pr: Prestataire): void {
    if (!pr.id) {
      return;
    }
    this.http
      .put<Prestataire>(`${this.baseUrl}/prestataires/${pr.id}`, pr)
      .pipe(
        timeout(6000),
        catchError(() => {
          this.notifier('Erreur lors de la mise à jour du pourcentage.', true);
          return of(null);
        })
      )
      .subscribe((res) => {
        if (!res) {
          return;
        }
        this.notifier(`Commission de ${pr.nom} mise à jour (${pr.pourcentageCommission}%).`, false);
        this.chargerTout();
      });
  }

  getAjustementDraft(prestataireId: number): AjustementDraft {
    let draft = this.ajustementsDrafts.get(prestataireId);
    if (!draft) {
      draft = {
        typeMouvement: 'VERSEMENT_ANTICIPE',
        montant: null,
        motif: '',
      };
      this.ajustementsDrafts.set(prestataireId, draft);
    }
    return draft;
  }

  getResteAPayer(p: ResumePrestataireMensuel): number {
    const partDue = Number(p.partPrestataireFcfa ?? 0);
    const dejaVerse = Number(p.montantVerseFcfa ?? 0);
    return partDue - dejaVerse;
  }

  private appliquerTransitSurLigne(
    p: ResumePrestataireMensuel,
    typeMouvement: TypeTransitPartenaire,
    valeurSaisie: number
  ): {
    ligneMiseAJour: ResumePrestataireMensuel;
    montantAvant: number;
    montantApres: number;
    montantTrace: number;
  } {
    const montantAvant = Number(p.partPrestataireFcfa ?? 0);
    let partDueApres = montantAvant;
    let verseApres = Number(p.montantVerseFcfa ?? 0);
    let montantTrace = valeurSaisie;

    if (typeMouvement === 'VERSEMENT_ANTICIPE') {
      verseApres = verseApres + valeurSaisie;
      montantTrace = valeurSaisie;
    } else if (typeMouvement === 'AJUSTEMENT_HAUSSE') {
      partDueApres = montantAvant + valeurSaisie;
      montantTrace = valeurSaisie;
    } else if (typeMouvement === 'AJUSTEMENT_BAISSE') {
      partDueApres = montantAvant - valeurSaisie;
      montantTrace = -valeurSaisie;
    }

    const resteApres = partDueApres - verseApres;

    const ligneMiseAJour: ResumePrestataireMensuel = {
      ...p,
      partPrestataireFcfa: partDueApres,
      montantVerseFcfa: verseApres,
      resteAPayerFcfa: resteApres,
    };

    return {
      ligneMiseAJour,
      montantAvant,
      montantApres: partDueApres,
      montantTrace,
    };
  }

  enregistrerTransitPartenaire(p: ResumePrestataireMensuel): void {
    const draft = this.getAjustementDraft(p.prestataireId);
    const valeurSaisie = Number(draft.montant ?? 0);

    if (!valeurSaisie || Number.isNaN(valeurSaisie) || valeurSaisie <= 0) {
      this.notifier('Veuillez saisir un montant strictement positif.', true);
      return;
    }

    const motifClean = draft.motif.trim();
    if (!motifClean) {
      this.notifier('Veuillez renseigner un motif ou une référence de transit pour la traçabilité.', true);
      return;
    }

    const { ligneMiseAJour, montantAvant, montantApres, montantTrace } =
      this.appliquerTransitSurLigne(p, draft.typeMouvement, valeurSaisie);

    if (!this.resume) {
      this.resume = {
        moisComptable: this.moisSelectionne,
        devise: 'FCFA',
        nbRenouvellements: 0,
        montantBrutTotalFcfa: 0,
        partPromoteurTotalFcfa: 0,
        partPrestatairesTotalFcfa: 0,
        parPrestataire: [],
        mouvements: [],
      };
    }

    const idx = this.resume.parPrestataire.findIndex(
      (item) => Number(item.prestataireId) === Number(p.prestataireId)
    );
    if (idx >= 0) {
      this.resume.parPrestataire[idx] = ligneMiseAJour;
    } else {
      this.resume.parPrestataire.push(ligneMiseAJour);
    }

    this.resume.partPrestatairesTotalFcfa = this.resume.parPrestataire.reduce(
      (acc, item) => acc + Number(item.partPrestataireFcfa ?? 0),
      0
    );
    this.reconstruireApercuPartenaires();

    const payload: TransitPartenaireHistorique = {
      moisComptable: this.moisSelectionne,
      prestataireId: p.prestataireId,
      prestataireNom: p.prestataireNom,
      typeMouvement: draft.typeMouvement,
      montant: montantTrace,
      montantAvant,
      montantApres,
      motif: motifClean,
      auteur: 'Staff / Admin',
      dateOperation: new Date().toISOString(),
    };

    this.savingTransitPrestataireId = p.prestataireId;
    const resteFormate = `${this.getResteAPayer(ligneMiseAJour)} FCFA`;

    this.http
      .post<TransitPartenaireHistorique>(`${this.baseUrl}/transits`, payload)
      .pipe(
        timeout(6000),
        catchError(() => of(null))
      )
      .subscribe((saved) => {
        this.savingTransitPrestataireId = null;
        this.historiqueTransits = [saved ?? payload, ...this.historiqueTransits];
        this.ajustementsDrafts.set(p.prestataireId, {
          typeMouvement: 'VERSEMENT_ANTICIPE',
          montant: null,
          motif: '',
        });
        this.notifier(
          `Mouvement enregistré pour ${p.prestataireNom} (${this.getLibelleTypeTransit(draft.typeMouvement)}). Reste à payer : ${resteFormate}.`,
          false
        );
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

  getLibelleTypeTransit(type: TypeTransitPartenaire): string {
    switch (type) {
      case 'VERSEMENT_ANTICIPE':
        return 'Avance / Versement';
      case 'AJUSTEMENT_HAUSSE':
        return 'Ajustement (+)';
      case 'AJUSTEMENT_BAISSE':
        return 'Correction / Retrait (-)';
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