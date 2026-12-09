import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, Subscription, catchError, finalize, forkJoin, of, tap, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ClientAbonnementService } from '../../services/client-abonnement.service';
import { FinanceEventService } from '../../services/finance-event.service';
import { UserProfile } from '../../models/user.model';
import { AuthService } from '../../services/auth.service';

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
  detteMaterielleFcfa?: number;
  actif?: boolean;
}

export interface MaterielPrisLigne {
  id?: number;
  clientId?: number | null;
  prestataireId: number | null;
  prestataireNom?: string;
  beneficiaireNom?: string;
  moisComptable?: string;
  designation: string;
  quantite: number;
  prixUnitaireFcfa: number;
  totalFcfa: number;
  rembourse?: boolean;
  datePrise?: string;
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
  detteMaterielleFcfa?: number;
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

export type TypeTransitPartenaire =
  | 'VERSEMENT'
  | 'AVANCE'
  | 'DETTE_PART_PROMOTEUR'
  | 'DETTE_MATERIEL'
  | 'REMBOURSEMENT_MATERIEL';

export interface TransitPartenaireHistorique {
  id?: number;
  moisComptable: string;
  prestataireId: number;
  prestataireNom: string;
  beneficiaireNom?: string;
  clientNom?: string;
  profilOffre?: string;
  origineLibelle?: string;
  montantBrutFcfa?: number;
  partPrestataireFcfa?: number;
  partPromoteurFcfa?: number;
  typeMouvement: TypeTransitPartenaire | string;
  montant: number;
  montantAvant?: number | null;
  montantApres?: number | null;
  motif?: string;
  auteur?: string;
  dateOperation: string;
}

export interface AjustementDraft {
  typeMouvement: 'VERSEMENT' | 'AVANCE';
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
  private authService = inject(AuthService);
  private readonly financeEventService = inject(FinanceEventService);
  private readonly baseUrl = `${environment.apiUrl}/finance`;
  private readonly refreshTrigger$ = new Subject<void>();

  private routeSub: Subscription | null = null;
  private refreshSub: Subscription | null = null;
  private chargementSub: Subscription | null = null;
  private serviceMaterielSub: Subscription | null = null;
  private serviceFinanceSub: Subscription | null = null;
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

  private readonly onMaterielRefreshEvent = (): void => {
    this.requeteMateriels().subscribe();
    this.requetePrestataires().subscribe();
  };

  currentUser: UserProfile | null = null;
  vueActive: VueFinanceType = 'partenaires';

  moisSelectionne = new Date().toISOString().slice(0, 7);
  resume: ResumeMensuelFinance | null = null;
  partPromoteurAfficheFcfa = 0;
  totalOperationsAffiche = 0;
  montantBrutAfficheFcfa = 0;
  mouvements: MouvementFinanceMensuel[] = [];
  filtreBeneficiaireJournal = 'TOUS';
  pageMouvements = 0;
  taillePageMouvements = 200;
  totalMouvements = 0;
  totalPagesMouvements = 0;
  chargementMouvements = false;
  tarifs: PackageTarif[] = [];
  prestataires: Prestataire[] = [];
  historiqueTransits: TransitPartenaireHistorique[] = [];
  prestataireFiltreHistoriqueId: number | null = null;
  chargementHistoriqueTransits = false;
  savingTransitPrestataireId: number | null = null;
  savingPourcentageId: number | null = null;
  savingTarifKey: string | null = null;
  chargementEnCours = false;

  prestataireSelectionneMaterielId: number | null = null;
  nouveauMateriel = {
    designation: 'Modem / ONU',
    quantite: 1,
    prixUnitaireFcfa: 10000,
  };
  lignesMaterielPrestataire: MaterielPrisLigne[] = [];
  savingRemboursementMateriel = false;

  private readonly ajustementsDrafts = new Map<number, AjustementDraft>();
  private readonly tauxDraftsLigne = new Map<number, number>();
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
    window.addEventListener('finance:materiel-refresh', this.onMaterielRefreshEvent);
    this.currentUser = this.authService.getCurrentUser();
    this.serviceMaterielSub = this.financeEventService.materielRefresh$.subscribe(() => {
      this.onMaterielRefreshEvent();
    });

    this.serviceFinanceSub = this.financeEventService.financeRefresh$.subscribe(() => {
      this.onFinanceRefreshEvent();
    });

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
    window.removeEventListener('finance:materiel-refresh', this.onMaterielRefreshEvent);
    this.routeSub?.unsubscribe();
    this.refreshSub?.unsubscribe();
    this.chargementSub?.unsubscribe();
    this.serviceMaterielSub?.unsubscribe();
    this.serviceFinanceSub?.unsubscribe();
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

  getMontantMaxAvancePromoteur(p: ResumePrestataireMensuel): number {
    return Math.max(0, Number(p.partPrestataireFcfa ?? 0));
  }

  getResteAPayer(p: ResumePrestataireMensuel): number {
    return Number(p.partPrestataireFcfa ?? 0);
  }

  getLignesMaterielAffichees(): MaterielPrisLigne[] {
    if (!this.prestataireSelectionneMaterielId) {
      return this.lignesMaterielPrestataire;
    }
    return this.lignesMaterielPrestataire.filter(
      (l) => Number(l.prestataireId) === Number(this.prestataireSelectionneMaterielId)
    );
  }

  getTotalDetteMaterielleAffichee(): number {
    return this.getLignesMaterielAffichees()
      .filter((l) => !l.rembourse)
      .reduce((sum, l) => sum + Number(l.totalFcfa ?? 0), 0);
  }

  ajouterMaterielPrestataire(): void {
    const designation = (this.nouveauMateriel.designation ?? '').trim();
    const quantite = Math.max(1, Number(this.nouveauMateriel.quantite ?? 1));
    const prixUnitaire = Math.max(0, Number(this.nouveauMateriel.prixUnitaireFcfa ?? 0));

    if (!designation || prixUnitaire <= 0) {
      this.notifier('Indiquez la désignation et un prix unitaire supérieur à 0.', true);
      return;
    }

    const prId =
      this.prestataireSelectionneMaterielId ??
      (this.prestataires[0]?.id ? Number(this.prestataires[0].id) : null);

    if (!prId) {
      this.notifier('Sélectionnez un prestataire avant d’ajouter du matériel.', true);
      return;
    }

    const totalFcfa = quantite * prixUnitaire;
    const nomPrestataire = this.getNomPrestataire(prId);
    const nowIso = new Date().toISOString();

    const ligneTemp: MaterielPrisLigne = {
      prestataireId: prId,
      prestataireNom: nomPrestataire,
      beneficiaireNom: 'Promoteur',
      moisComptable: this.moisSelectionne,
      designation,
      quantite,
      prixUnitaireFcfa: prixUnitaire,
      totalFcfa,
      rembourse: false,
      datePrise: nowIso,
    };

    this.lignesMaterielPrestataire = [ligneTemp, ...this.lignesMaterielPrestataire];
    this.ajusterDetteLocalePrestataire(prId, totalFcfa);

    const transitDette: TransitPartenaireHistorique = {
      moisComptable: this.moisSelectionne,
      prestataireId: prId,
      prestataireNom: nomPrestataire,
      beneficiaireNom: 'Promoteur',
      clientNom: `Matériel (${designation}) — ${nomPrestataire}`,
      profilOffre: `${designation} x${quantite}`,
      origineLibelle: 'Matériel pris chez le promoteur',
      typeMouvement: 'DETTE_MATERIEL',
      montant: totalFcfa,
      montantBrutFcfa: totalFcfa,
      partPromoteurFcfa: totalFcfa,
      partPrestataireFcfa: -totalFcfa,
      motif: `Matériel pris chez le promoteur : ${designation} x${quantite}`,
      auteur: 'Staff / Admin',
      dateOperation: nowIso,
    };
    this.historiqueTransits = [transitDette, ...this.historiqueTransits];
    this.reconstruireVueMensuelle();

    forkJoin({
      mat: this.http
        .post<MaterielPrisLigne>(`${this.baseUrl}/materiels`, ligneTemp)
        .pipe(timeout(6000), catchError(() => of(null))),
      transit: this.http
        .post<TransitPartenaireHistorique>(`${this.baseUrl}/transits`, transitDette)
        .pipe(timeout(6000), catchError(() => of(null))),
    }).subscribe(({ mat }) => {
      if (mat?.id != null) {
        this.lignesMaterielPrestataire = this.lignesMaterielPrestataire.map((item) =>
          item === ligneTemp ? { ...item, id: mat.id } : item
        );
      }
    });

    this.notifier(
      `${designation} (${this.fmt(totalFcfa)} FCFA) ajouté en dette matérielle pour ${nomPrestataire}.`,
      false
    );
  }

  supprimerLigneMateriel(ligne: MaterielPrisLigne): void {
    const montant = Number(ligne.totalFcfa ?? 0);
    if (!ligne.rembourse && ligne.prestataireId) {
      this.ajusterDetteLocalePrestataire(ligne.prestataireId, -montant);
    }
    this.lignesMaterielPrestataire = this.lignesMaterielPrestataire.filter((item) => item !== ligne);

    if (ligne.id != null) {
      this.http
        .delete(`${this.baseUrl}/materiels/${ligne.id}`)
        .pipe(
          timeout(6000),
          catchError(() => {
            this.notifier('Erreur lors de la suppression du matériel côté serveur.', true);
            this.requeteMateriels().subscribe();
            return of(null);
          })
        )
        .subscribe((res) => {
          if (res) {
            this.notifier(`${ligne.designation} retiré avec succès.`, false);
            this.requeteMateriels().subscribe();
            this.requetePrestataires().subscribe();
          }
        });
    }
  }

  rembourserLigneMateriel(ligne: MaterielPrisLigne): void {
    if (ligne.rembourse) {
      return;
    }
    const prId = Number(ligne.prestataireId ?? this.prestataireSelectionneMaterielId ?? 0);
    if (!prId) {
      this.notifier('Prestataire introuvable pour ce matériel.', true);
      return;
    }
    const montantRembourse = Number(ligne.totalFcfa ?? 0);
    if (montantRembourse <= 0) {
      return;
    }

    this.savingRemboursementMateriel = true;
    const nomPrestataire = ligne.prestataireNom || this.getNomPrestataire(prId);
    const nowIso = new Date().toISOString();

    this.lignesMaterielPrestataire = this.lignesMaterielPrestataire.map((l) =>
      l === ligne ? { ...l, rembourse: true } : l
    );

    this.appliquerRemboursementDansEtatMensuelEtJournal(
      prId,
      nomPrestataire,
      montantRembourse,
      ligne.designation,
      nowIso
    );

    const requetes = [];
    if (ligne.id != null) {
      requetes.push(
        this.http
          .put(`${this.baseUrl}/materiels/${ligne.id}`, { ...ligne, rembourse: true })
          .pipe(timeout(6000), catchError(() => of(null)))
      );
    }
    requetes.push(
      this.http
        .post(`${this.baseUrl}/prestataires/${prId}/rembourser-dette`, {
          montantVerse: montantRembourse,
          moisComptable: this.moisSelectionne,
          beneficiaireNom: 'Promoteur',
        })
        .pipe(timeout(6000), catchError(() => of(null)))
    );

    forkJoin(requetes)
      .pipe(
        finalize(() => {
          this.savingRemboursementMateriel = false;
        })
      )
      .subscribe(() => {
        this.notifier(
          `Matériel "${ligne.designation}" (${this.fmt(montantRembourse)} FCFA) remboursé au Promoteur.`,
          false
        );
        this.chargerTout();
      });
  }

  rembourserDetteMaterielle(): void {
    const prId =
      this.prestataireSelectionneMaterielId ??
      (this.lignesMaterielPrestataire.find((l) => !l.rembourse && l.prestataireId)?.prestataireId ?? null);

    if (!prId) {
      this.notifier('Aucun prestataire sélectionné pour le remboursement.', true);
      return;
    }

    const lignesARembourser = this.lignesMaterielPrestataire.filter(
      (l) => !l.rembourse && Number(l.prestataireId) === Number(prId)
    );
    const montantRembourse = lignesARembourser.reduce(
      (sum, l) => sum + Number(l.totalFcfa ?? 0),
      0
    );

    if (montantRembourse <= 0) {
      this.notifier('Aucune dette matérielle à rembourser pour ce prestataire.', true);
      return;
    }

    this.savingRemboursementMateriel = true;
    const nomPrestataire = this.getNomPrestataire(prId);
    const nowIso = new Date().toISOString();
    const libelleMateriels = lignesARembourser.map((l) => l.designation).join(', ') || 'Matériel';

    this.lignesMaterielPrestataire = this.lignesMaterielPrestataire.map((l) =>
      !l.rembourse && Number(l.prestataireId) === Number(prId) ? { ...l, rembourse: true } : l
    );

    this.appliquerRemboursementDansEtatMensuelEtJournal(
      prId,
      nomPrestataire,
      montantRembourse,
      libelleMateriels,
      nowIso
    );

    this.http
      .post(`${this.baseUrl}/prestataires/${prId}/rembourser-dette`, {
        montantVerse: montantRembourse,
        moisComptable: this.moisSelectionne,
        beneficiaireNom: 'Promoteur',
      })
      .pipe(
        timeout(6000),
        catchError(() => of(null)),
        finalize(() => {
          this.savingRemboursementMateriel = false;
        })
      )
      .subscribe(() => {
        this.notifier(
          `Dette matérielle de ${this.fmt(montantRembourse)} FCFA remboursée par ${nomPrestataire} au profit du Promoteur.`,
          false
        );
        this.chargerTout();
      });
  }

  private appliquerRemboursementDansEtatMensuelEtJournal(
    prId: number,
    nomPrestataire: string,
    montantRembourse: number,
    libelleMateriel: string,
    dateIso: string
  ): void {
    this.apercuPartenaires = this.apercuPartenaires.map((p) => {
      if (Number(p.prestataireId) !== Number(prId)) {
        return p;
      }
      const nextDette = Math.max(0, Number(p.detteMaterielleFcfa ?? 0) - montantRembourse);
      const nextPartDue = Math.max(0, Number(p.partPrestataireFcfa ?? 0) - montantRembourse);
      const nextVerse = Number(p.montantVerseFcfa ?? 0) + montantRembourse;
      return {
        ...p,
        detteMaterielleFcfa: nextDette,
        partPrestataireFcfa: nextPartDue,
        montantVerseFcfa: nextVerse,
        resteAPayerFcfa: nextPartDue,
      };
    });

    if (this.resume?.parPrestataire) {
      this.resume = {
        ...this.resume,
        partPromoteurTotalFcfa:
          Number(this.resume.partPromoteurTotalFcfa ?? 0) + montantRembourse,
        parPrestataire: this.apercuPartenaires.map((item) => ({ ...item })),
      };
    }

    const transitRemboursement: TransitPartenaireHistorique = {
      moisComptable: this.moisSelectionne,
      prestataireId: prId,
      prestataireNom: nomPrestataire,
      beneficiaireNom: 'Promoteur',
      clientNom: `Remboursement matériel — ${nomPrestataire}`,
      profilOffre: libelleMateriel,
      origineLibelle: 'Remboursement dette matérielle',
      typeMouvement: 'REMBOURSEMENT_MATERIEL',
      montant: montantRembourse,
      montantBrutFcfa: montantRembourse,
      partPromoteurFcfa: montantRembourse,
      partPrestataireFcfa: -montantRembourse,
      motif: `Remboursement matériel (${libelleMateriel}) par ${nomPrestataire}`,
      auteur: 'Staff / Admin',
      dateOperation: dateIso,
    };

    this.historiqueTransits = [transitRemboursement, ...this.historiqueTransits];
    this.reconstruireVueMensuelle();
  }

  private ajusterDetteLocalePrestataire(prestataireId: number, delta: number): void {
    this.apercuPartenaires = this.apercuPartenaires.map((p) => {
      if (Number(p.prestataireId) !== Number(prestataireId)) {
        return p;
      }
      const nextDette = Math.max(0, Number(p.detteMaterielleFcfa ?? 0) + delta);
      return { ...p, detteMaterielleFcfa: nextDette };
    });
  }

  private determinerBeneficiaire(m: MouvementFinanceMensuel): string {
    if (
      m.typeMouvement === 'DETTE_PART_PROMOTEUR' ||
      m.typeMouvement === 'DETTE_MATERIEL' ||
      m.typeMouvement === 'REMBOURSEMENT_MATERIEL' ||
      m.typeMouvement === 'VERSEMENT'
    ) {
      return 'Promoteur';
    }
    if (m.beneficiaireNom && m.beneficiaireNom.trim()) {
      return m.beneficiaireNom.trim();
    }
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
    if (m.typeMouvement === 'DETTE_PART_PROMOTEUR') {
      return 'Part promoteur (Encaissement prestataire)';
    }
    if (m.typeMouvement === 'DETTE_MATERIEL') {
      return 'Matériel pris chez le promoteur';
    }
    if (m.typeMouvement === 'REMBOURSEMENT_MATERIEL') {
      return 'Remboursement dette matérielle';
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
      detteMaterielleFcfa: Number(p.detteMaterielleFcfa ?? 0),
      partPromoteurFcfa: Number(p.partPromoteurFcfa ?? 0),
    };
  }

  getApercuPartenaires(): ResumePrestataireMensuel[] {
    return this.apercuPartenaires;
  }

  getTauxDraftLigne(p: ResumePrestataireMensuel): number {
    const id = Number(p.prestataireId);
    return this.tauxDraftsLigne.has(id)
      ? this.tauxDraftsLigne.get(id)!
      : Number(p.tauxCommission ?? 0);
  }

  setTauxDraftLigne(prestataireId: number, valeur: number | string): void {
    const num = Number(String(valeur ?? '').replace(',', '.').trim());
    this.tauxDraftsLigne.set(Number(prestataireId), Number.isNaN(num) ? 0 : num);
  }

  onPourcentagePrestataireChange(pr: Prestataire, valeur: number | string): void {
    const num = Number(String(valeur ?? '').replace(',', '.').trim());
    pr.pourcentageCommission = Number.isNaN(num) ? 0 : num;
  }

  getOptionsBeneficiairesJournal(): string[] {
    const beneficiaires = new Set<string>();
    if (this.isSuperAdmin) {
      beneficiaires.add('Promoteur');
    }
    for (const pr of this.prestataires) {
      if (pr.nom && pr.nom.trim()) {
        beneficiaires.add(pr.nom.trim());
      }
    }
    for (const m of this.tousMouvementsMois) {
      const b = (m.beneficiaireNom ?? this.determinerBeneficiaire(m)).trim();
      if (b.toLowerCase() === 'promoteur') {
        if (this.isSuperAdmin) {
          beneficiaires.add('Promoteur');
        }
      } else if (b) {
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
      if (!this.prestataireSelectionneMaterielId) {
        this.prestataireSelectionneMaterielId = prId;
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
        detteMaterielleFcfa: Number(pr.detteMaterielleFcfa ?? 0),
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

    this.apercuPartenaires = Array.from(resumeMap.values()).map((l) => {
      const normalise = this.normaliserLignePrestataire(l);
      if (!this.tauxDraftsLigne.has(normalise.prestataireId)) {
        this.tauxDraftsLigne.set(normalise.prestataireId, normalise.tauxCommission);
      }
      return normalise;
    });

    this.partPromoteurAfficheFcfa = Number(this.resume?.partPromoteurTotalFcfa ?? 0);
    this.montantBrutAfficheFcfa = Number(this.resume?.montantBrutTotalFcfa ?? 0);

    const lignesTransit: MouvementFinanceMensuel[] = transitsMois.map((tr, idx) => {
      const montantAbs = Math.abs(Number(tr.montant ?? 0));
      const estVersement =
        tr.typeMouvement === 'VERSEMENT' || tr.typeMouvement === 'REMBOURSEMENT_MATERIEL';
      const estDettePromoteur =
        tr.typeMouvement === 'DETTE_PART_PROMOTEUR' || tr.typeMouvement === 'DETTE_MATERIEL';
      const detailAction =
        tr.profilOffre ||
        (tr.typeMouvement === 'DETTE_MATERIEL'
          ? 'Matériel dû'
          : tr.typeMouvement === 'DETTE_PART_PROMOTEUR'
            ? 'Part promoteur'
            : tr.typeMouvement === 'REMBOURSEMENT_MATERIEL'
              ? 'Remboursement matériel'
              : estVersement
                ? 'Versement'
                : 'Avance');
      const origineDetail =
        tr.origineLibelle ||
        (tr.motif
          ? `Transaction effectuée (${detailAction} — ${tr.motif})`
          : `Transaction effectuée (${detailAction})`);

      return this.enrichirMouvement({
        id: tr.id ? `transit-${tr.id}` : `transit-${tr.dateOperation}-${idx}`,
        moisComptable: tr.moisComptable || this.moisSelectionne,
        clientNom:
          tr.clientNom ||
          (tr.motif
            ? `${this.getLibelleTypeTransit(tr.typeMouvement)} : ${tr.motif}`
            : this.getLibelleTypeTransit(tr.typeMouvement)),
        profilOffre: detailAction,
        sourceType: 'TRANSIT',
        typeMouvement: tr.typeMouvement,
        origineLibelle: origineDetail,
        beneficiaireNom:
          tr.beneficiaireNom ||
          (estDettePromoteur || estVersement ? 'Promoteur' : tr.prestataireNom || 'Promoteur'),
        prestataireId: tr.prestataireId,
        prestataireNom: tr.prestataireNom,
        tauxCommission: 0,
        montantBrutFcfa: Number(tr.montantBrutFcfa ?? montantAbs),
        partPrestataireFcfa:
          tr.partPrestataireFcfa ?? (estVersement || estDettePromoteur ? -montantAbs : montantAbs),
        partPromoteurFcfa:
          tr.partPromoteurFcfa ?? (estVersement || estDettePromoteur ? montantAbs : -montantAbs),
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

  trackByTransitId(index: number, item: TransitPartenaireHistorique): number | string {
    return item.id ?? `${item.prestataireId}-${item.dateOperation}-${index}`;
  }

  trackByTarif(index: number, tarif: PackageTarif): number | string {
    return tarif.id ?? tarif.profilOffre ?? index;
  }

  trackByMateriel(index: number, item: MaterielPrisLigne): number | string {
    return item.id ?? `${item.prestataireId}-${item.designation}-${index}`;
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
      materiels: this.requeteMateriels(),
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

  private requeteMateriels() {
    return this.http
      .get<MaterielPrisLigne[]>(`${this.baseUrl}/materiels`, {
        params: { mois: this.moisSelectionne },
      })
      .pipe(
        timeout(6000),
        tap((liste) => {
          if (Array.isArray(liste)) {
            this.lignesMaterielPrestataire = liste.map((item) => ({
              ...item,
              beneficiaireNom: item.beneficiaireNom || 'Promoteur',
              quantite: Number(item.quantite ?? 1),
              prixUnitaireFcfa: Number(item.prixUnitaireFcfa ?? 0),
              totalFcfa: Number(
                item.totalFcfa ?? Number(item.quantite ?? 1) * Number(item.prixUnitaireFcfa ?? 0)
              ),
              rembourse: Boolean(item.rembourse),
            }));
          }
        }),
        catchError(() => of([] as MaterielPrisLigne[]))
      );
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
          ? data.map((pr) => {
              const pct = Number(pr.pourcentageCommission ?? 0);
              if (pr.id != null) {
                this.tauxDraftsLigne.set(Number(pr.id), pct);
              }
              return {
                ...pr,
                pourcentageCommission: pct,
                detteMaterielleFcfa: Number(pr.detteMaterielleFcfa ?? 0),
              };
            })
          : [];
        this.reconstruireVueMensuelle();
      }),
      catchError((err) => {
        console.error('[Finance] Erreur GET /finance/prestataires:', err);
        return of([] as Prestataire[]);
      })
    );
  }

  private fusionnerTarifsAvecProfils(
    tarifsExistants: PackageTarif[] | null | undefined,
    profils: string[] | null | undefined
  ): PackageTarif[] {
    const existantsMap = new Map<string, PackageTarif>();
    for (const t of tarifsExistants ?? []) {
      const profil = String(t?.profilOffre ?? '').trim();
      if (!profil) {
        continue;
      }
      existantsMap.set(profil.toLowerCase(), {
        id: t.id,
        profilOffre: profil,
        montantFcfa: Number(t.montantFcfa ?? 0),
      });
    }

    const vus = new Set<string>();
    const resultat: PackageTarif[] = [];

    for (const rawProfil of profils ?? []) {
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
      resultat.push({
        id: existant?.id,
        profilOffre: existant?.profilOffre ?? profil,
        montantFcfa: Number(existant?.montantFcfa ?? 0),
      });
    }

    for (const [key, existant] of existantsMap.entries()) {
      if (!vus.has(key)) {
        vus.add(key);
        resultat.push(existant);
      }
    }

    return resultat.sort((a, b) => a.profilOffre.localeCompare(b.profilOffre, 'fr'));
  }

  private requeteTarifs() {
    return forkJoin({
      tarifs: this.http.get<PackageTarif[]>(`${this.baseUrl}/tarifs`).pipe(
        timeout(6000),
        catchError((err) => {
          console.error('[Finance] Erreur GET /finance/tarifs:', err);
          return of([] as PackageTarif[]);
        })
      ),
      profils: this.clientAbonnementService.getUserProfiles().pipe(
        timeout(5000),
        catchError(() => of([] as string[]))
      ),
    }).pipe(
      tap(({ tarifs, profils }) => {
        this.tarifs = this.fusionnerTarifsAvecProfils(tarifs, profils);
      })
    );
  }

  private requeteHistoriqueTransits() {
    this.chargementHistoriqueTransits = true;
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
        }),
        finalize(() => {
          this.chargementHistoriqueTransits = false;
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
    this.requeteTarifs().subscribe();
  }

  chargerPrestataires(): void {
    this.requetePrestataires().subscribe();
  }

  onTarifMontantChange(tarif: PackageTarif, valeur: number | string): void {
    const cleaned = String(valeur ?? '').replace(',', '.').trim();
    const num = Number(cleaned);
    tarif.montantFcfa = Number.isNaN(num) || num < 0 ? 0 : num;
  }

  sauvegarderTarif(tarif: PackageTarif): void {
    const profilClean = String(tarif.profilOffre ?? '').trim();
    const montant = Number(tarif.montantFcfa ?? 0);

    if (!profilClean) {
      this.notifier('Le nom du package est manquant.', true);
      return;
    }
    if (Number.isNaN(montant) || montant < 0) {
      this.notifier('Le tarif doit être un montant positif ou nul.', true);
      return;
    }

    const cle = profilClean.toLowerCase();
    this.savingTarifKey = cle;

    const payload: PackageTarif = {
      id: tarif.id,
      profilOffre: profilClean,
      montantFcfa: montant,
    };

    this.http
      .put<PackageTarif>(`${this.baseUrl}/tarifs`, payload)
      .pipe(
        timeout(6000),
        catchError((err) => {
          const msg = err?.error?.message || 'Erreur lors de la mise à jour du tarif.';
          this.notifier(msg, true);
          return of(null);
        }),
        finalize(() => {
          this.savingTarifKey = null;
        })
      )
      .subscribe((res) => {
        if (!res) {
          return;
        }
        const tarifMisAJour: PackageTarif = {
          id: res.id ?? tarif.id,
          profilOffre: res.profilOffre ?? profilClean,
          montantFcfa: Number(res.montantFcfa ?? montant),
        };

        this.tarifs = this.tarifs.map((item) =>
          item.profilOffre.trim().toLowerCase() === cle ? tarifMisAJour : item
        );

        this.notifier(
          `Tarif ${tarifMisAJour.profilOffre} enregistré (${this.fmt(tarifMisAJour.montantFcfa)} FCFA).`,
          false
        );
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
    this.mettreAJourPrestataire({
      ...pr,
      pourcentageCommission: pct,
    });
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
        this.tauxDraftsLigne.set(Number(pr.id), pct);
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
      beneficiaireNom: draft.typeMouvement === 'VERSEMENT' ? 'Promoteur' : p.prestataireNom,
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

  selectionnerPrestataireHistorique(
    prestataireId: number | null,
    scrollVersHistorique = false
  ): void {
    this.prestataireFiltreHistoriqueId =
      prestataireId !== null && prestataireId !== undefined ? Number(prestataireId) : null;

    if (this.historiqueTransits.length === 0) {
      this.requeteHistoriqueTransits().subscribe();
    }

    if (scrollVersHistorique) {
      setTimeout(() => {
        document
          .getElementById('historiqueTransitsSection')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
    }
  }

  getHistoriqueFiltre(): TransitPartenaireHistorique[] {
    const parMois = this.historiqueTransits.filter(
      (h) => !h.moisComptable || h.moisComptable === this.moisSelectionne
    );
    if (this.prestataireFiltreHistoriqueId === null) {
      return parMois;
    }
    return parMois.filter(
      (h) => Number(h.prestataireId) === Number(this.prestataireFiltreHistoriqueId)
    );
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
      case 'DETTE_PART_PROMOTEUR':
        return 'Dette part promoteur (Encaissement prestataire)';
      case 'DETTE_MATERIEL':
        return 'Dette matériel (Pris chez promoteur)';
      case 'REMBOURSEMENT_MATERIEL':
        return 'Remboursement matériel (Prestataire → Promoteur)';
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

  get isSuperAdmin(): boolean {
    return this.currentUser?.roles.some((role) => role.name === 'ROLE_SUPER_ADMIN') ?? false;
  }
}