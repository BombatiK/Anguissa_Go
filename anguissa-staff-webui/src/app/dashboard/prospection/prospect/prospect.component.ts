import { Component, HostListener, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import * as L from 'leaflet';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../services/auth.service';
import { extractRoleNames, isOnlyProspectionRole } from '../../../authorization/prospection.guard';
import {
  ClientAbonnementService,
  CreateClientPayload,
} from '../../../services/client-abonnement.service';
import {
  FinanceEventService,
  MaterielClientPayload,
} from '../../../services/finance-event.service';

export type StatutProspection =
  | 'NOUVEAU'
  | 'A_RELANCER'
  | 'INTERESSE'
  | 'CONVERTI'
  | 'NON_INTERESSE';

export interface ClientProspecte {
  id?: number;
  nom: string;
  prenom: string;
  telephone: string;
  email?: string | null;
  macAdresse?: string | null;
  positionGps?: string | null;
  statutProspection: StatutProspection;
  commentaire?: string | null;
  dateProspection?: string;
  dateMiseAJour?: string;
  groupe?: string | null;
  creePar?: string | null;
  createdBy?: string | null;
  auteurNom?: string | null;
  userNom?: string | null;
  utilisateur?: string | null;
  username?: string | null;
  createur?: {
    username?: string;
    nom?: string;
    prenom?: string;
    name?: string;
    email?: string;
  } | null;
  user?: {
    username?: string;
    nom?: string;
    prenom?: string;
    name?: string;
    email?: string;
  } | null;
  createurId?: number | string | null;
  userId?: number | string | null;
}

export interface ProspectFormModel {
  nom: string;
  prenom: string;
  telephone: string;
  email: string;
  positionGps: string;
  statutProspection: StatutProspection;
  commentaire: string;
}

export interface PrestataireOption {
  id: number;
  nom: string;
  pourcentageCommission: number;
  actif?: boolean;
}

export interface ConversionClientFormModel {
  prospectId: number | null;
  nom: string;
  prenom: string;
  telephone: string;
  macAdresse: string;
  profilOffre: string;
  email: string;
  positionGps: string;
  sourceType: 'PROMOTEUR' | 'PRESTATAIRE';
  prestataireId: number | null;
}

type CreateClientAvecMaterielPayload = CreateClientPayload & {
  detteMaterielle?: number | null;
  materiels?: MaterielClientPayload[];
};

@Component({
  selector: 'app-client-prospection',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './prospect.component.html',
  styleUrls: ['./prospect.component.scss'],
})
export class ClientProspectionComponent implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly clientAbonnementService = inject(ClientAbonnementService);
  private readonly financeEventService = inject(FinanceEventService);
  private readonly apiUrl = `${environment.apiUrl}/prospects`;

  private static readonly TOAST_DURATION_MS = 4500;

  uniquementProspection = false;
  isAdminOrSuperAdmin = false;
  currentUsername = '';
  currentUserId: string | null = null;
  private identitesUtilisateurCourant: string[] = [];

  prospects: ClientProspecte[] = [];
  filteredProspects: ClientProspecte[] = [];
  loading = false;
  saving = false;
  deletingId: number | null = null;

  searchQuery = '';
  filtreStatut: 'TOUS' | StatutProspection = 'TOUS';

  toastMessage = '';
  toastType: 'success' | 'error' = 'success';
  toastProgress = 100;
  toastAnimKey = 0;
  private toastTimeout: ReturnType<typeof setTimeout> | null = null;
  private toastInterval: ReturnType<typeof setInterval> | null = null;

  showProspectModal = false;
  editingProspectId: number | null = null;
  prospectForm: ProspectFormModel = this.creerFormulaireVide();

  showConversionModal = false;
  convertingClient = false;
  offresDisponibles: string[] = [];
  prestatairesDisponibles: PrestataireOption[] = [];
  conversionForm: ConversionClientFormModel = this.creerFormulaireConversionVide();
  convMaterielPrisChezPromoteur = false;
  convMontantAVerserPromoteur: number | string | null = null;
  convMotifMaterielPromoteur = '';

  showMapPicker = false;
  locatingGps = false;
  pickerLatInput = '';
  pickerLngInput = '';
  private pickerMap: L.Map | null = null;
  private pickerMarker: L.CircleMarker | null = null;

  ngOnInit(): void {
    const roles = extractRoleNames(this.authService);
    this.uniquementProspection = isOnlyProspectionRole(roles);
    this.isAdminOrSuperAdmin =
      roles.includes('ROLE_SUPER_ADMIN') ||
      roles.includes('ROLE_ADMIN') ||
      roles.includes('SUPER_ADMIN') ||
      roles.includes('ADMIN');

    this.initialiserIdentiteUtilisateur();
    this.chargerProspects();

    if (this.isAdminOrSuperAdmin) {
      this.chargerProfilsOffres();
      this.chargerPrestatairesActifs();
    }
  }

  ngOnDestroy(): void {
    this.clearToast();
    this.detruireCartePicker();
  }

  private normaliserTexteIdentite(valeur: unknown): string {
    if (typeof valeur !== 'string') {
      return '';
    }
    return valeur.trim().toLowerCase().replace(/\s+/g, ' ');
  }

  private initialiserIdentiteUtilisateur(): void {
    const authAny = this.authService as unknown as {
      getCurrentUser?: () => Record<string, unknown> | null;
      currentUser$?: { getValue?: () => Record<string, unknown> | null };
      getUsername?: () => string;
      getUser?: () => Record<string, unknown> | null;
    };

    const userObj =
      authAny.getCurrentUser?.() ??
      authAny.currentUser$?.getValue?.() ??
      authAny.getUser?.() ??
      this.lireUtilisateurDepuisStockage();

    const prenom = typeof userObj?.['prenom'] === 'string' ? userObj['prenom'].trim() : '';
    const nom = typeof userObj?.['nom'] === 'string' ? userObj['nom'].trim() : '';
    const nomComplet = [prenom, nom].filter(Boolean).join(' ').trim();
    const nomCompletInverse = [nom, prenom].filter(Boolean).join(' ').trim();
    const jwtIdentifiant = this.extraireIdentifiantDepuisJwt();

    const candidatsBruts = [
      typeof userObj?.['username'] === 'string' ? userObj['username'].trim() : '',
      nomComplet,
      nomCompletInverse,
      typeof userObj?.['userName'] === 'string' ? userObj['userName'].trim() : '',
      typeof userObj?.['name'] === 'string' ? userObj['name'].trim() : '',
      typeof userObj?.['fullName'] === 'string' ? userObj['fullName'].trim() : '',
      typeof userObj?.['login'] === 'string' ? userObj['login'].trim() : '',
      typeof userObj?.['sub'] === 'string' ? userObj['sub'].trim() : '',
      typeof userObj?.['email'] === 'string' ? userObj['email'].trim() : '',
      (authAny.getUsername?.() ?? '').toString().trim(),
      jwtIdentifiant,
    ];

    const candidatsValides = candidatsBruts.filter(
      (val) => Boolean(val) && this.normaliserTexteIdentite(val) !== 'utilisateur'
    );

    this.identitesUtilisateurCourant = Array.from(
      new Set(
        candidatsValides
          .map((val) => this.normaliserTexteIdentite(val))
          .filter((val) => val.length > 0)
      )
    );

    this.currentUsername = candidatsValides[0] || 'Utilisateur';

    const rawId = userObj?.['id'] ?? userObj?.['userId'] ?? userObj?.['sub'];
    this.currentUserId =
      rawId !== undefined && rawId !== null && String(rawId).trim() !== ''
        ? String(rawId).trim()
        : null;
  }

  private lireUtilisateurDepuisStockage(): Record<string, unknown> | null {
    const keys = ['anguissa_user', 'currentUser', 'user', 'auth_user', 'profile'];
    for (const storage of [localStorage, sessionStorage]) {
      for (const key of keys) {
        try {
          const raw = storage.getItem(key);
          if (!raw) {
            continue;
          }
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          if (parsed && typeof parsed === 'object') {
            if (parsed['user'] && typeof parsed['user'] === 'object') {
              return parsed['user'] as Record<string, unknown>;
            }
            return parsed;
          }
        } catch {
          // Ignorer les entrées non JSON
        }
      }
    }
    return null;
  }

  private extraireIdentifiantDepuisJwt(): string {
    const tokenKeys = ['jwt_token', 'token', 'access_token', 'jwt', 'authToken', 'anguissa_token'];
    for (const storage of [localStorage, sessionStorage]) {
      for (const key of tokenKeys) {
        const token = storage.getItem(key);
        if (!token || !token.includes('.')) {
          continue;
        }
        try {
          const parts = token.split('.');
          if (parts.length < 2) {
            continue;
          }
          const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
          const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
          const payload = JSON.parse(atob(padded)) as Record<string, unknown>;
          const val =
            (typeof payload['username'] === 'string' && payload['username'].trim()) ||
            (typeof payload['name'] === 'string' && payload['name'].trim()) ||
            (typeof payload['preferred_username'] === 'string' &&
              payload['preferred_username'].trim()) ||
            (typeof payload['sub'] === 'string' && payload['sub'].trim()) ||
            (typeof payload['email'] === 'string' && payload['email'].trim()) ||
            '';
          if (val) {
            return val;
          }
        } catch {
          // Ignorer si le token n'est pas un JWT décodable
        }
      }
    }
    return '';
  }

  retourDashboard(): void {
    if (this.uniquementProspection) {
      this.router.navigate(['/prospection']);
      return;
    }

    if (this.isAdminOrSuperAdmin) {
      this.router.navigate(['/admin/dashboard']);
    } else {
      this.router.navigate(['/staff/dashboard']);
    }
  }

  deconnexion(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  private formaterObjetUtilisateur(
    u?: { username?: string; nom?: string; prenom?: string; name?: string; email?: string } | null
  ): string {
    if (!u) {
      return '';
    }
    const complet = [u.prenom, u.nom]
      .filter((part): part is string => Boolean(part && String(part).trim()))
      .join(' ')
      .trim();
    return (complet || u.username || u.name || u.email || '').toString().trim();
  }

  getEnregistrePar(prospect: ClientProspecte): string {
    const candidat =
      prospect.creePar ||
      prospect.createdBy ||
      prospect.auteurNom ||
      prospect.userNom ||
      prospect.utilisateur ||
      prospect.username ||
      this.formaterObjetUtilisateur(prospect.createur) ||
      this.formaterObjetUtilisateur(prospect.user) ||
      prospect.groupe ||
      '';
    const propre = String(candidat).trim();
    return propre || '—';
  }

  getGroupeCreateur(prospect: ClientProspecte): string {
    return this.getEnregistrePar(prospect);
  }

  estCreateurPersonnel(prospect: ClientProspecte): boolean {
    const createurNorm = this.normaliserTexteIdentite(this.getEnregistrePar(prospect));
    if (!createurNorm || createurNorm === '—' || this.identitesUtilisateurCourant.length === 0) {
      return false;
    }

    return this.identitesUtilisateurCourant.includes(createurNorm);
  }

  peutModifierOuSupprimer(prospect: ClientProspecte): boolean {
    if (this.isAdminOrSuperAdmin) {
      return true;
    }

    return this.estCreateurPersonnel(prospect);
  }

  private chargerProfilsOffres(): void {
    this.clientAbonnementService.getUserProfiles().subscribe({
      next: (profiles) => {
        const propres = (profiles ?? [])
          .map((p) => (p ?? '').trim())
          .filter((p) => p.length > 0);
        this.offresDisponibles = Array.from(new Set(propres));
        if (this.offresDisponibles.length > 0 && !this.conversionForm.profilOffre) {
          this.conversionForm.profilOffre = this.offresDisponibles[0];
        }
      },
      error: () => {
        this.offresDisponibles = [];
      },
    });
  }

  private chargerPrestatairesActifs(): void {
    this.http.get<unknown>(`${environment.apiUrl}/finance/prestataires`).subscribe({
      next: (res) => {
        const listeBrute = Array.isArray(res)
          ? res
          : Array.isArray((res as { content?: unknown[] })?.content)
            ? (res as { content: unknown[] }).content
            : Array.isArray((res as { data?: unknown[] })?.data)
              ? (res as { data: unknown[] }).data
              : [];

        this.prestatairesDisponibles = listeBrute
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => {
            const idNum = Number(item['id'] ?? item['prestataireId'] ?? 0);
            const nomStr = String(item['nom'] ?? item['name'] ?? '').trim();
            const tauxRaw =
              item['pourcentageCommission'] ??
              item['pourcentage_commission'] ??
              item['commission'] ??
              0;
            const tauxNum = Number(String(tauxRaw).replace('%', '').replace(',', '.').trim());
            return {
              id: Number.isNaN(idNum) ? 0 : idNum,
              nom: nomStr,
              pourcentageCommission: Number.isNaN(tauxNum) ? 0 : tauxNum,
              actif: item['actif'] === false ? false : true,
            };
          })
          .filter((p) => p.actif !== false);
      },
      error: () => {
        this.prestatairesDisponibles = [];
      },
    });
  }

  private creerFormulaireConversionVide(): ConversionClientFormModel {
    return {
      prospectId: null,
      nom: '',
      prenom: '',
      telephone: '',
      macAdresse: '',
      profilOffre: this.offresDisponibles[0] ?? '',
      email: '',
      positionGps: '',
      sourceType: 'PROMOTEUR',
      prestataireId: null,
    };
  }

  private reinitialiserChampsMaterielConversion(): void {
    this.convMaterielPrisChezPromoteur = false;
    this.convMontantAVerserPromoteur = null;
    this.convMotifMaterielPromoteur = '';
  }

  convertirEnClient(prospect: ClientProspecte): void {
    if (!this.isAdminOrSuperAdmin) {
      this.afficherToast(
        'Seuls les administrateurs et super administrateurs peuvent convertir un prospect en client.',
        'error'
      );
      return;
    }

    this.fermerModal();
    this.chargerProfilsOffres();
    this.chargerPrestatairesActifs();
    this.reinitialiserChampsMaterielConversion();

    this.conversionForm = {
      prospectId: prospect.id ?? null,
      nom: prospect.nom ?? '',
      prenom: prospect.prenom ?? '',
      telephone: prospect.telephone ?? '',
      macAdresse: prospect.macAdresse ?? '',
      profilOffre: this.offresDisponibles[0] ?? '',
      email: prospect.email ?? '',
      positionGps: prospect.positionGps ?? '',
      sourceType: 'PROMOTEUR',
      prestataireId: null,
    };

    this.showConversionModal = true;
  }

  fermerConversionModal(): void {
    this.showConversionModal = false;
    this.convertingClient = false;
    this.reinitialiserChampsMaterielConversion();
    this.conversionForm = this.creerFormulaireConversionVide();
  }

  onConversionSourceTypeChange(): void {
    if (this.conversionForm.sourceType !== 'PRESTATAIRE') {
      this.conversionForm.prestataireId = null;
      this.reinitialiserChampsMaterielConversion();
    } else if (!this.conversionForm.prestataireId && this.prestatairesDisponibles.length > 0) {
      this.conversionForm.prestataireId = this.prestatairesDisponibles[0].id;
    }
  }

  validerConversionEnClient(): void {
    if (this.convertingClient) {
      return;
    }

    const nom = this.conversionForm.nom.trim();
    const prenom = this.conversionForm.prenom.trim();
    const telephone = this.conversionForm.telephone.trim();

    const manquants: string[] = [];
    if (!nom) manquants.push('nom');
    if (!prenom) manquants.push('prénom');
    if (!telephone) manquants.push('téléphone');

    if (manquants.length > 0) {
      this.afficherToast(
        `Veuillez renseigner le(s) champ(s) obligatoire(s) : ${manquants.join(', ')}.`,
        'error'
      );
      return;
    }

    const estPrestataire = this.conversionForm.sourceType === 'PRESTATAIRE';
    if (estPrestataire && !this.conversionForm.prestataireId) {
      this.afficherToast(
        'Veuillez renseigner le champ obligatoire : prestataire référent.',
        'error'
      );
      return;
    }

    const rawMontant =
      typeof this.convMontantAVerserPromoteur === 'string'
        ? this.convMontantAVerserPromoteur.replace(',', '.').trim()
        : this.convMontantAVerserPromoteur;
    const montantMateriel = rawMontant === '' || rawMontant === null ? 0 : Number(rawMontant);

    if (
      estPrestataire &&
      this.convMaterielPrisChezPromoteur &&
      (!montantMateriel || Number.isNaN(montantMateriel) || montantMateriel <= 0)
    ) {
      this.afficherToast(
        'Veuillez renseigner un montant à verser au promoteur strictement positif.',
        'error'
      );
      return;
    }

    const aDuMateriel =
      estPrestataire && this.convMaterielPrisChezPromoteur && montantMateriel > 0;
    const nomClient = `${prenom} ${nom}`.trim();
    const profilOffrePropre = this.conversionForm.profilOffre?.trim() || undefined;
    const designationMateriel =
      this.convMotifMaterielPromoteur.trim() ||
      `Matériel installation (${profilOffrePropre || 'Offre'}) - ${nomClient}`;

    const materielsPayload: MaterielClientPayload[] = aDuMateriel
      ? [
          {
            designation: designationMateriel,
            quantite: 1,
            prixUnitaire: Math.abs(montantMateriel),
          },
        ]
      : [];

    const payload: CreateClientAvecMaterielPayload = {
      nom,
      prenom,
      telephone,
      macAdresse: this.conversionForm.macAdresse.trim() || '',
      email: this.conversionForm.email.trim() || '',
      positionGps: this.conversionForm.positionGps.trim() || '',
      sourceType: estPrestataire ? 'PRESTATAIRE' : 'PROMOTEUR',
      prestataireId: estPrestataire ? this.conversionForm.prestataireId : null,
      profilOffre: profilOffrePropre,
      detteMaterielle: aDuMateriel ? Math.abs(montantMateriel) : null,
      materiels: materielsPayload,
    };

    const prospectId = this.conversionForm.prospectId;
    const motifFinal =
      this.convMotifMaterielPromoteur.trim() ||
      `Rappel recouvrement matériel (${profilOffrePropre || 'Offre'}) - Client ${nomClient}`;

    this.convertingClient = true;

    this.clientAbonnementService.createClient(payload).subscribe({
      next: (createdResponse) => {
        this.convertingClient = false;
        this.showConversionModal = false;
        this.reinitialiserChampsMaterielConversion();
        this.afficherToast(
          `Prospect converti en client (${prenom} ${nom}).`,
          'success'
        );

        if (aDuMateriel && payload.prestataireId) {
          const moisCourant = new Date().toISOString().slice(0, 7);
          const prSelectionne = this.prestatairesDisponibles.find(
            (p) => p.id === payload.prestataireId
          );
          const createdObj = (createdResponse ?? {}) as { id?: number };

          this.http
            .post(`${environment.apiUrl}/finance/transits`, {
              moisComptable: moisCourant,
              prestataireId: payload.prestataireId,
              prestataireNom: prSelectionne?.nom ?? `Prestataire #${payload.prestataireId}`,
              typeMouvement: 'AJUSTEMENT_BAISSE',
              montant: -Math.abs(montantMateriel),
              motif: motifFinal,
              auteur: this.currentUsername || 'Staff / Admin',
              dateOperation: new Date().toISOString(),
            })
            .subscribe({
              next: () => {
                this.financeEventService.notifyClientCreated({
                  sourceType: payload.sourceType,
                  prestataireId: payload.prestataireId,
                  detteMaterielle: payload.detteMaterielle,
                  materiels: payload.materiels,
                });
              },
              error: () => {
                this.http
                  .post(`${environment.apiUrl}/finance/materiels`, {
                    clientId: createdObj.id ?? null,
                    prestataireId: payload.prestataireId,
                    moisComptable: moisCourant,
                    designation: designationMateriel,
                    quantite: 1,
                    prixUnitaireFcfa: Math.abs(montantMateriel),
                  })
                  .subscribe({
                    next: () => {
                      this.financeEventService.notifyClientCreated({
                        sourceType: payload.sourceType,
                        prestataireId: payload.prestataireId,
                        detteMaterielle: payload.detteMaterielle,
                        materiels: payload.materiels,
                      });
                    },
                    error: () => {
                      this.financeEventService.notifyClientCreated({
                        sourceType: payload.sourceType,
                        prestataireId: payload.prestataireId,
                        detteMaterielle: payload.detteMaterielle,
                        materiels: payload.materiels,
                      });
                    },
                  });
              },
            });
        } else {
          this.financeEventService.notifyClientCreated({
            sourceType: payload.sourceType,
            prestataireId: payload.prestataireId,
            detteMaterielle: null,
            materiels: [],
          });
        }

        if (prospectId != null) {
          this.prospects = this.prospects.map((item) =>
            item.id === prospectId ? { ...item, statutProspection: 'CONVERTI' } : item
          );
          this.appliquerFiltres();

          this.http
            .patch(`${this.apiUrl}/${prospectId}`, { statutProspection: 'CONVERTI' })
            .subscribe({
              next: () => this.chargerProspects(true),
              error: () => {
                // Conserver l'état local si le backend ne supporte pas le PATCH partiel
              },
            });
        } else {
          this.chargerProspects(true);
        }
      },
      error: (err) => {
        this.convertingClient = false;
        this.afficherToast(
          err?.error?.message || 'Erreur lors de la conversion du prospect en client.',
          'error'
        );
      },
    });
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.showMapPicker) {
      this.fermerSelecteurCarte();
    } else if (this.showConversionModal) {
      this.fermerConversionModal();
    } else if (this.showProspectModal) {
      this.fermerModal();
    }
  }

  private creerFormulaireVide(): ProspectFormModel {
    return {
      nom: '',
      prenom: '',
      telephone: '',
      email: '',
      positionGps: '',
      statutProspection: 'NOUVEAU',
      commentaire: '',
    };
  }

  private afficherToast(message: string, type: 'success' | 'error' = 'success'): void {
    this.stopToastTimers();

    this.toastMessage = message;
    this.toastType = type;
    this.toastProgress = 100;
    this.toastAnimKey++;

    const duration = ClientProspectionComponent.TOAST_DURATION_MS;
    const startTime = Date.now();

    this.toastInterval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const remainingPct = Math.max(0, 100 - (elapsed / duration) * 100);
      this.toastProgress = remainingPct;
      if (remainingPct <= 0 && this.toastInterval) {
        clearInterval(this.toastInterval);
        this.toastInterval = null;
      }
    }, 40);

    this.toastTimeout = setTimeout(() => {
      this.clearToast();
    }, duration);
  }

  private stopToastTimers(): void {
    if (this.toastTimeout) {
      clearTimeout(this.toastTimeout);
      this.toastTimeout = null;
    }
    if (this.toastInterval) {
      clearInterval(this.toastInterval);
      this.toastInterval = null;
    }
  }

  clearToast(): void {
    this.stopToastTimers();
    this.toastMessage = '';
    this.toastProgress = 100;
  }

  chargerProspects(silent = false): void {
    if (!silent) {
      this.loading = true;
    }

    this.http.get<ClientProspecte[]>(this.apiUrl).subscribe({
      next: (data) => {
        const liste = Array.isArray(data) ? data : [];
        this.prospects = liste.map((item) => {
          const existant = item.id != null ? this.prospects.find((p) => p.id === item.id) : undefined;
          const auteur =
            item.creePar ||
            item.createdBy ||
            item.auteurNom ||
            item.userNom ||
            item.utilisateur ||
            item.username ||
            this.formaterObjetUtilisateur(item.createur) ||
            this.formaterObjetUtilisateur(item.user) ||
            item.groupe ||
            (existant?.creePar && existant.creePar !== '—' ? existant.creePar : '') ||
            (existant?.groupe && existant.groupe !== '—' ? existant.groupe : '') ||
            '—';

          return {
            ...item,
            creePar: auteur,
            createdBy: item.createdBy || (auteur !== '—' ? auteur : null),
            groupe: auteur,
          };
        });
        this.appliquerFiltres();
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.afficherToast('Impossible de charger la liste des prospects.', 'error');
      },
    });
  }

  appliquerFiltres(): void {
    const q = this.searchQuery.trim().toLowerCase();

    this.filteredProspects = this.prospects.filter((p) => {
      if (this.filtreStatut !== 'TOUS' && p.statutProspection !== this.filtreStatut) {
        return false;
      }

      if (!q) {
        return true;
      }

      const enregistrePar = this.getEnregistrePar(p).toLowerCase();

      return (
        (p.nom ?? '').toLowerCase().includes(q) ||
        (p.prenom ?? '').toLowerCase().includes(q) ||
        (p.telephone ?? '').toLowerCase().includes(q) ||
        enregistrePar.includes(q) ||
        (p.email ?? '').toLowerCase().includes(q) ||
        (p.positionGps ?? '').toLowerCase().includes(q) ||
        (p.commentaire ?? '').toLowerCase().includes(q)
      );
    });
  }

  reinitialiserFiltres(): void {
    this.searchQuery = '';
    this.filtreStatut = 'TOUS';
    this.appliquerFiltres();
  }

  get hasActiveFilter(): boolean {
    return this.searchQuery.trim().length > 0 || this.filtreStatut !== 'TOUS';
  }

  ouvrirNouveauProspect(): void {
    this.fermerSelecteurCarte();
    this.showConversionModal = false;
    this.editingProspectId = null;
    this.prospectForm = this.creerFormulaireVide();
    this.showProspectModal = true;
  }

  ouvrirEditionProspect(prospect: ClientProspecte): void {
    if (!this.peutModifierOuSupprimer(prospect)) {
      this.afficherToast(
        'Vous ne pouvez modifier que les enregistrements que vous avez créés.',
        'error'
      );
      return;
    }

    this.fermerSelecteurCarte();
    this.showConversionModal = false;
    this.editingProspectId = prospect.id ?? null;
    this.prospectForm = {
      nom: prospect.nom ?? '',
      prenom: prospect.prenom ?? '',
      telephone: prospect.telephone ?? '',
      email: prospect.email ?? '',
      positionGps: prospect.positionGps ?? '',
      statutProspection: prospect.statutProspection ?? 'NOUVEAU',
      commentaire: prospect.commentaire ?? '',
    };
    this.showProspectModal = true;
  }

  fermerModal(): void {
    this.fermerSelecteurCarte();
    this.showProspectModal = false;
    this.editingProspectId = null;
  }

  enregistrerProspect(): void {
    if (this.saving) {
      return;
    }

    const prospectExistant = this.editingProspectId
      ? this.prospects.find((item) => item.id === this.editingProspectId)
      : undefined;

    if (this.editingProspectId && prospectExistant && !this.peutModifierOuSupprimer(prospectExistant)) {
      this.afficherToast(
        'Action refusée : cet enregistrement appartient à un autre utilisateur.',
        'error'
      );
      return;
    }

    const nom = this.prospectForm.nom.trim();
    const prenom = this.prospectForm.prenom.trim();
    const telephone = this.prospectForm.telephone.trim();

    const manquants: string[] = [];
    if (!nom) manquants.push('nom');
    if (!prenom) manquants.push('prénom');
    if (!telephone) manquants.push('téléphone');

    if (manquants.length > 0) {
      this.afficherToast(
        `Veuillez renseigner le(s) champ(s) obligatoire(s) : ${manquants.join(', ')}.`,
        'error'
      );
      return;
    }

    const auteurExistant = prospectExistant ? this.getEnregistrePar(prospectExistant) : '—';
    const createurEffectif =
      prospectExistant && auteurExistant !== '—' ? auteurExistant : this.currentUsername;

    const payload: Partial<ClientProspecte> = {
      nom,
      prenom,
      telephone,
      email: this.prospectForm.email.trim() || null,
      positionGps: this.prospectForm.positionGps.trim() || null,
      statutProspection: this.prospectForm.statutProspection,
      commentaire: this.prospectForm.commentaire.trim() || null,
      creePar: createurEffectif,
      createdBy: createurEffectif,
      groupe: createurEffectif,
    };

    this.saving = true;

    const requete$ = this.editingProspectId
      ? this.http.put<ClientProspecte>(`${this.apiUrl}/${this.editingProspectId}`, payload)
      : this.http.post<ClientProspecte>(this.apiUrl, payload);

    requete$.subscribe({
      next: (saved) => {
        this.saving = false;
        const estModification = Boolean(this.editingProspectId);
        const auteurPersiste =
          saved?.creePar ||
          saved?.createdBy ||
          saved?.groupe ||
          createurEffectif;

        const ligneEnrichie: ClientProspecte = {
          ...(prospectExistant ?? {}),
          ...(saved ?? {}),
          nom,
          prenom,
          telephone,
          email: payload.email,
          positionGps: payload.positionGps,
          statutProspection: payload.statutProspection!,
          commentaire: payload.commentaire,
          creePar: auteurPersiste,
          createdBy: auteurPersiste,
          groupe: auteurPersiste,
        };

        if (estModification && this.editingProspectId != null) {
          this.prospects = this.prospects.map((p) =>
            p.id === this.editingProspectId ? ligneEnrichie : p
          );
        } else {
          this.prospects = [ligneEnrichie, ...this.prospects];
        }
        this.appliquerFiltres();

        this.fermerModal();
        this.afficherToast(
          estModification ? 'Prospect mis à jour.' : 'Prospect enregistré.',
          'success'
        );
        this.chargerProspects(true);
      },
      error: (err) => {
        this.saving = false;
        this.afficherToast(
          err?.error?.message || "Erreur lors de l'enregistrement du prospect.",
          'error'
        );
      },
    });
  }

  supprimerProspect(prospect: ClientProspecte): void {
    if (!this.peutModifierOuSupprimer(prospect)) {
      this.afficherToast(
        'Vous ne pouvez supprimer que les enregistrements que vous avez créés.',
        'error'
      );
      return;
    }

    if (!prospect.id || this.deletingId === prospect.id) {
      return;
    }

    const nomComplet = `${prospect.prenom ?? ''} ${prospect.nom ?? ''}`.trim() || 'ce prospect';
    if (!confirm(`Supprimer le prospect "${nomComplet}" ?`)) {
      return;
    }

    this.deletingId = prospect.id;
    this.http.delete(`${this.apiUrl}/${prospect.id}`).subscribe({
      next: () => {
        this.deletingId = null;
        this.prospects = this.prospects.filter((p) => p.id !== prospect.id);
        this.appliquerFiltres();
        this.afficherToast('Prospect supprimé.', 'success');
      },
      error: () => {
        this.deletingId = null;
        this.afficherToast('Erreur lors de la suppression.', 'error');
      },
    });
  }

  getLibelleStatut(statut: StatutProspection): string {
    switch (statut) {
      case 'A_RELANCER':
        return 'À relancer';
      case 'INTERESSE':
        return 'Intéressé';
      case 'CONVERTI':
        return 'Converti';
      case 'NON_INTERESSE':
        return 'Non intéressé';
      default:
        return 'Nouveau';
    }
  }

  getStatutClass(statut: StatutProspection): string {
    switch (statut) {
      case 'INTERESSE':
        return 'badge-interesse';
      case 'CONVERTI':
        return 'badge-converti';
      case 'A_RELANCER':
        return 'badge-relance';
      case 'NON_INTERESSE':
        return 'badge-non-interesse';
      default:
        return 'badge-nouveau';
    }
  }

  ouvrirPositionDansGoogleMaps(positionGps?: string | null, event?: Event): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    const query = (positionGps ?? '').trim();
    if (!query) {
      this.afficherToast('Aucune coordonnée GPS renseignée.', 'error');
      return;
    }
    window.open(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
      '_blank',
      'noopener,noreferrer'
    );
  }

  ouvrirSelecteurCarte(): void {
    const sourceGps = this.showConversionModal
      ? this.conversionForm.positionGps
      : this.prospectForm.positionGps;
    const raw = (sourceGps ?? '').trim();
    const parts = raw.split(',').map((p) => p.trim());
    if (parts.length === 2 && !Number.isNaN(Number(parts[0])) && !Number.isNaN(Number(parts[1]))) {
      this.pickerLatInput = parts[0];
      this.pickerLngInput = parts[1];
    } else {
      this.pickerLatInput = '3.8480';
      this.pickerLngInput = '11.5021';
    }
    this.showMapPicker = true;

    setTimeout(() => {
      this.initialiserCartePicker();
    }, 50);
  }

  fermerSelecteurCarte(): void {
    this.showMapPicker = false;
    this.detruireCartePicker();
  }

  private detruireCartePicker(): void {
    if (this.pickerMap) {
      this.pickerMap.remove();
      this.pickerMap = null;
      this.pickerMarker = null;
    }
  }

  private initialiserCartePicker(): void {
    this.detruireCartePicker();
    const container = document.getElementById('prospect-leaflet-picker-map');
    if (!container) {
      return;
    }

    const latNum = Number(this.pickerLatInput);
    const lngNum = Number(this.pickerLngInput);
    const lat = !Number.isNaN(latNum) && this.pickerLatInput.trim() !== '' ? latNum : 3.848;
    const lng = !Number.isNaN(lngNum) && this.pickerLngInput.trim() !== '' ? lngNum : 11.5021;

    this.pickerMap = L.map(container).setView([lat, lng], 16);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap',
    }).addTo(this.pickerMap);

    this.pickerMarker = L.circleMarker([lat, lng], {
      radius: 9,
      color: '#1d4ed8',
      weight: 3,
      fillColor: '#3b82f6',
      fillOpacity: 0.85,
    }).addTo(this.pickerMap);

    this.pickerMap.on('click', (e: L.LeafletMouseEvent) => {
      const clickedLat = e.latlng.lat.toFixed(6);
      const clickedLng = e.latlng.lng.toFixed(6);
      this.pickerLatInput = clickedLat;
      this.pickerLngInput = clickedLng;
      this.pickerMarker?.setLatLng([e.latlng.lat, e.latlng.lng]);
    });

    setTimeout(() => {
      this.pickerMap?.invalidateSize();
    }, 100);
  }

  synchroniserMarqueurDepuisInputs(): void {
    if (!this.pickerMap || !this.pickerMarker) {
      return;
    }
    const latNum = Number(this.pickerLatInput);
    const lngNum = Number(this.pickerLngInput);
    if (
      this.pickerLatInput.trim() !== '' &&
      this.pickerLngInput.trim() !== '' &&
      !Number.isNaN(latNum) &&
      !Number.isNaN(lngNum)
    ) {
      this.pickerMarker.setLatLng([latNum, lngNum]);
      this.pickerMap.setView([latNum, lngNum], this.pickerMap.getZoom());
    }
  }

  utiliserPositionActuelleCarte(): void {
    if (!navigator.geolocation) {
      this.afficherToast("La géolocalisation n'est pas supportée par ce navigateur.", 'error');
      return;
    }

    this.locatingGps = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.locatingGps = false;
        this.pickerLatInput = pos.coords.latitude.toFixed(6);
        this.pickerLngInput = pos.coords.longitude.toFixed(6);
        this.synchroniserMarqueurDepuisInputs();
        this.afficherToast('Position GPS actuelle récupérée.', 'success');
      },
      () => {
        this.locatingGps = false;
        this.afficherToast('Impossible de récupérer la position GPS actuelle.', 'error');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  validerCoordonneesCarte(): void {
    const lat = this.pickerLatInput.trim();
    const lng = this.pickerLngInput.trim();
    if (!lat || !lng || Number.isNaN(Number(lat)) || Number.isNaN(Number(lng))) {
      this.afficherToast(
        'Veuillez cliquer sur la carte ou saisir des coordonnées valides.',
        'error'
      );
      return;
    }
    const coords = `${lat}, ${lng}`;
    if (this.showConversionModal) {
      this.conversionForm.positionGps = coords;
    } else {
      this.prospectForm.positionGps = coords;
    }
    this.fermerSelecteurCarte();
  }
}