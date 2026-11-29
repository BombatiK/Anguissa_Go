import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, forkJoin } from 'rxjs';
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
  mouvements: MouvementFinanceMensuel[];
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
  private routeSub: Subscription | null = null;

  vueActive: VueFinanceType = 'partenaires';

  moisSelectionne = new Date().toISOString().slice(0, 7);
  resume: ResumeMensuelFinance | null = null;
  tarifs: PackageTarif[] = [];
  prestataires: Prestataire[] = [];
  historiqueTransits: TransitPartenaireHistorique[] = [];
  prestataireFiltreHistoriqueId: number | null = null;
  savingTransitPrestataireId: number | null = null;

  private readonly ajustementsDrafts = new Map<number, AjustementDraft>();

  nouveauPrestataire: Prestataire = {
    nom: '',
    telephone: '',
    pourcentageCommission: 20,
    actif: true,
  };
  message = '';
  isError = false;

  ngOnInit(): void {
    this.routeSub = this.route.queryParamMap.subscribe((params) => {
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
    });

    this.chargerTout();
  }

  ngOnDestroy(): void {
    this.routeSub?.unsubscribe();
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

  getApercuPartenaires(): ResumePrestataireMensuel[] {
    const resumeMap = new Map<number, ResumePrestataireMensuel>();
    for (const p of this.resume?.parPrestataire ?? []) {
      resumeMap.set(p.prestataireId, {
        ...p,
        montantVerseFcfa: p.montantVerseFcfa ?? 0,
      });
    }

    for (const pr of this.prestataires) {
      if (pr.id && !resumeMap.has(pr.id)) {
        resumeMap.set(pr.id, {
          prestataireId: pr.id,
          prestataireNom: pr.nom,
          tauxCommission: pr.pourcentageCommission ?? 0,
          nbRenouvellements: 0,
          montantBrutFcfa: 0,
          partPrestataireFcfa: 0,
          montantVerseFcfa: 0,
          resteAPayerFcfa: 0,
          partPromoteurFcfa: 0,
        });
      }
    }

    return Array.from(resumeMap.values());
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
    this.chargerResumeMensuel();
    this.chargerTarifs();
    this.chargerPrestataires();
  }

  chargerResumeMensuel(): void {
    this.http
      .get<ResumeMensuelFinance>(`${this.baseUrl}/mensuel`, {
        params: { mois: this.moisSelectionne },
      })
      .subscribe({
        next: (data) => {
          this.resume = {
            ...data,
            parPrestataire: (data?.parPrestataire ?? []).map((p) => ({
              ...p,
              montantVerseFcfa: p.montantVerseFcfa ?? 0,
            })),
            mouvements: data?.mouvements ?? [],
          };
          this.historiqueTransits = data?.transits ?? [];
          this.chargerHistoriqueTransits();
        },
        error: () => this.notifier('Impossible de charger le résumé mensuel.', true),
      });
  }

  chargerHistoriqueTransits(): void {
    this.http
      .get<TransitPartenaireHistorique[]>(`${this.baseUrl}/transits`, {
        params: { mois: this.moisSelectionne },
      })
      .subscribe({
        next: (liste) => {
          this.historiqueTransits = liste ?? [];
        },
        error: () => {
          // Conserve les transits déjà chargés si l'endpoint dédié est indisponible
        },
      });
  }

  chargerTarifs(): void {
    forkJoin({
      profils: this.clientAbonnementService.getUserProfiles(),
      tarifsExistants: this.http.get<PackageTarif[]>(`${this.baseUrl}/tarifs`),
    }).subscribe({
      next: ({ profils, tarifsExistants }) => {
        const existantsMap = new Map<string, PackageTarif>();
        for (const t of tarifsExistants ?? []) {
          if (t?.profilOffre) {
            existantsMap.set(t.profilOffre.trim().toLowerCase(), t);
          }
        }

        const listeProfils = Array.isArray(profils) ? profils : [];
        const fusionnes: PackageTarif[] = [];
        const vus = new Set<string>();

        for (const rawProfil of listeProfils) {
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
            montantFcfa: existant?.montantFcfa ?? 0,
          });
        }

        for (const [key, existant] of existantsMap.entries()) {
          if (!vus.has(key)) {
            vus.add(key);
            fusionnes.push({
              id: existant.id,
              profilOffre: existant.profilOffre,
              montantFcfa: existant.montantFcfa ?? 0,
            });
          }
        }

        this.tarifs = fusionnes;
      },
      error: () => {
        this.clientAbonnementService.getUserProfiles().subscribe({
          next: (profils) => {
            this.tarifs = (profils ?? [])
              .map((p) => String(p ?? '').trim())
              .filter(Boolean)
              .map((profilOffre) => ({ profilOffre, montantFcfa: 0 }));
          },
          error: () => {
            this.http.get<PackageTarif[]>(`${this.baseUrl}/tarifs`).subscribe({
              next: (data) => (this.tarifs = data ?? []),
              error: () =>
                this.notifier('Impossible de charger les profils et tarifs des packages.', true),
            });
          },
        });
      },
    });
  }

  chargerPrestataires(): void {
    this.http.get<Prestataire[]>(`${this.baseUrl}/prestataires`).subscribe({
      next: (data) => (this.prestataires = data ?? []),
      error: () => this.notifier('Impossible de charger les prestataires.', true),
    });
  }

  sauvegarderTarif(tarif: PackageTarif): void {
    this.http.put<PackageTarif>(`${this.baseUrl}/tarifs`, tarif).subscribe({
      next: () => {
        this.notifier(`Tarif ${tarif.profilOffre} mis à jour (${tarif.montantFcfa} FCFA).`, false);
        this.chargerTarifs();
      },
      error: () => this.notifier('Erreur lors de la mise à jour du tarif.', true),
    });
  }

  creerPrestataire(): void {
    if (!this.nouveauPrestataire.nom.trim()) {
      return;
    }
    this.http.post<Prestataire>(`${this.baseUrl}/prestataires`, this.nouveauPrestataire).subscribe({
      next: () => {
        this.nouveauPrestataire = {
          nom: '',
          telephone: '',
          pourcentageCommission: 20,
          actif: true,
        };
        this.notifier('Prestataire ajouté.', false);
        this.chargerPrestataires();
        this.chargerResumeMensuel();
      },
      error: () => this.notifier("Erreur lors de l'ajout du prestataire.", true),
    });
  }

  mettreAJourPrestataire(pr: Prestataire): void {
    if (!pr.id) {
      return;
    }
    this.http.put<Prestataire>(`${this.baseUrl}/prestataires/${pr.id}`, pr).subscribe({
      next: () => {
        this.notifier(`Commission de ${pr.nom} mise à jour (${pr.pourcentageCommission}%).`, false);
        this.chargerPrestataires();
        this.chargerResumeMensuel();
      },
      error: () => this.notifier('Erreur lors de la mise à jour du pourcentage.', true),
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
    if (typeof p.resteAPayerFcfa === 'number') {
      return p.resteAPayerFcfa;
    }
    const partDue = Number(p.partPrestataireFcfa ?? 0);
    const dejaVerse = Number(p.montantVerseFcfa ?? 0);
    return partDue - dejaVerse;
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

    const montantAvant = Number(p.partPrestataireFcfa ?? 0);
    let montantApres = montantAvant;
    let deltaVerse = 0;
    let montantTrace = valeurSaisie;

    if (draft.typeMouvement === 'VERSEMENT_ANTICIPE') {
      deltaVerse = valeurSaisie;
      montantTrace = valeurSaisie;
    } else if (draft.typeMouvement === 'AJUSTEMENT_HAUSSE') {
      montantApres = montantAvant + valeurSaisie;
      p.partPrestataireFcfa = montantApres;
      montantTrace = valeurSaisie;
    } else if (draft.typeMouvement === 'AJUSTEMENT_BAISSE') {
      montantApres = montantAvant - valeurSaisie;
      p.partPrestataireFcfa = montantApres;
      montantTrace = -valeurSaisie;
    }

    p.montantVerseFcfa = Number(p.montantVerseFcfa ?? 0) + deltaVerse;
    p.resteAPayerFcfa = Number(p.partPrestataireFcfa ?? 0) - Number(p.montantVerseFcfa ?? 0);

    if (this.resume) {
      const idx = this.resume.parPrestataire.findIndex((item) => item.prestataireId === p.prestataireId);
      if (idx >= 0) {
        this.resume.parPrestataire[idx] = { ...p };
      } else {
        this.resume.parPrestataire.push({ ...p });
      }
    }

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

    this.http.post<TransitPartenaireHistorique>(`${this.baseUrl}/transits`, payload).subscribe({
      next: (saved) => {
        this.savingTransitPrestataireId = null;
        this.historiqueTransits = [saved ?? payload, ...this.historiqueTransits];
        this.ajustementsDrafts.set(p.prestataireId, {
          typeMouvement: 'VERSEMENT_ANTICIPE',
          montant: null,
          motif: '',
        });
        this.notifier(
          `Mouvement enregistré pour ${p.prestataireNom} (${this.getLibelleTypeTransit(draft.typeMouvement)}).`,
          false
        );
      },
      error: () => {
        this.savingTransitPrestataireId = null;
        this.historiqueTransits = [payload, ...this.historiqueTransits];
        this.ajustementsDrafts.set(p.prestataireId, {
          typeMouvement: 'VERSEMENT_ANTICIPE',
          montant: null,
          motif: '',
        });
        this.notifier(
          `Transit ajouté localement pour ${p.prestataireNom} (vérifier l'endpoint /api/finance/transits).`,
          false
        );
      },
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
    return parMois.filter((h) => h.prestataireId === this.prestataireFiltreHistoriqueId);
  }

  getNomPrestataire(prestataireId: number): string {
    const fromResume = this.resume?.parPrestataire.find((p) => p.prestataireId === prestataireId);
    if (fromResume) {
      return fromResume.prestataireNom;
    }
    const fromList = this.prestataires.find((p) => p.id === prestataireId);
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
  }
}