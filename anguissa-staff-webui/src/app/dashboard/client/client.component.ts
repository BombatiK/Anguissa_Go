import { Component, HostListener, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { catchError, forkJoin, of } from 'rxjs';
import * as L from 'leaflet';
import {
  ClientAbonnementService,
  CreateClientPayload,
} from '../../services/client-abonnement.service';
import {
  FinanceEventService,
  MaterielClientPayload,
} from '../../services/finance-event.service';
import { Abonnement, Client } from '../../models/client-abonnement.model';
import { environment } from '../../../environments/environment';

export interface StatutAbonnementInfo {
  libelle: string;
  cssClass: string;
  pourcentageEcoule: number | null;
  joursRestants: number | null;
  dernierAbonnement: Abonnement | null;
  estExpire: boolean;
}

export interface PrestataireOption {
  id: number;
  nom: string;
  pourcentageCommission: number;
  actif?: boolean;
}

export type ModeEncaissementRenouvellement = 'VIREMENT_CLIENT' | 'VIREMENT_PRESTATAIRE';

export interface RenewalModalState {
  visible: boolean;
  client: Client | null;
  abonnement: Abonnement | null;
  estClientPrestataire: boolean;
  modeEncaissement: ModeEncaissementRenouvellement;
  montantPackage: number;
  tauxCommission: number;
  partPromoteurFcfa: number;
  partPrestataireFcfa: number;
}

type ClientWithMeta = Client &
  Record<string, unknown> & {
    actif?: boolean;
    prestataireNom?: string | null;
    prestataire?: {
      id?: number | string;
      nom?: string;
      pourcentageCommission?: number;
      commission?: number;
      tauxCommission?: number;
      pourcentage?: number;
    } | null;
  };

type ClientsApiResponse =
  | Client[]
  | { content?: Client[]; data?: Client[]; clients?: Client[] };

interface MikrotikSyncSummary {
  created?: number;
  updated?: number;
  unchanged?: number;
  deleted?: number;
  removed?: number;
  totalMikrotikUsers?: number;
}

type CreateClientAvecMaterielPayload = CreateClientPayload & {
  encaissementDirectPrestataire?: boolean;
  partPromoteurDue?: number;
  detteMaterielle?: number | null;
  materiels?: MaterielClientPayload[];
};

interface PackageTarifItem {
  profilOffre?: string;
  montantFcfa?: number;
}

@Component({
  selector: 'app-client-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './client.component.html',
  styleUrls: ['./client.component.scss'],
})
export class ClientDashboardComponent implements OnInit, OnDestroy {
  private readonly clientService = inject(ClientAbonnementService);
  private readonly financeEventService = inject(FinanceEventService);
  private readonly http = inject(HttpClient);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly location = inject(Location);
  private readonly router = inject(Router);

  private static readonly JOURS_RENOUVELLEMENT = 30;
  private static readonly DUREE_CYCLE_MS =
    ClientDashboardComponent.JOURS_RENOUVELLEMENT * 24 * 60 * 60 * 1000;
  private static readonly SEUIL_ROUGE_CLAIR_JOURS = 3;
  private static readonly SEUIL_ORANGE_POURCENTAGE = 50;

  isAdmin = false;
  isSuperAdmin = false;

  clients: Client[] = [];
  filteredClients: Client[] = [];
  loading = false;
  errorMessage = '';

  toastMessage = '';
  toastType: 'success' | 'error' = 'success';
  private toastTimeout: ReturnType<typeof setTimeout> | null = null;

  importingMikrotik = false;
  updatingMikrotik = false;
  renewingAboId: number | null = null;
  disablingClientId: number | null = null;
  deletingClientId: number | null = null;

  searchQuery = '';
  filtreStatut: 'TOUS' | 'ACTIFS' | 'EXPIRES' | 'DESACTIVES' = 'TOUS';
  triJoursRestants: 'AUCUN' | 'CROISSANT' | 'DECROISSANT' = 'AUCUN';

  expandedClientId: number | null = null;
  loadingHistoriqueClientId: number | null = null;

  offresDisponibles: string[] = [];
  prestatairesDisponibles: PrestataireOption[] = [];
  private tarifsCache: PackageTarifItem[] = [];

  renewalModal: RenewalModalState = {
    visible: false,
    client: null,
    abonnement: null,
    estClientPrestataire: false,
    modeEncaissement: 'VIREMENT_CLIENT',
    montantPackage: 0,
    tauxCommission: 0,
    partPromoteurFcfa: 0,
    partPrestataireFcfa: 0,
  };

  showNewClientModal = false;
  nouveauClientProfilOffre = '';
  encaissementDirectPrestataire = true;
  materielPrisChezPromoteur = false;
  montantAVerserPromoteur: number | string | null = null;
  motifMaterielPromoteur = '';
  newClientForm: CreateClientPayload = {
    nom: '',
    prenom: '',
    telephone: '',
    macAdresse: '',
    email: '',
    positionGps: '',
    sourceType: 'PROMOTEUR',
    prestataireId: null,
  };

  showUpdateModal = false;
  savingUpdate = false;
  updatingClient: Client | null = null;
  updatingAboId: number | null = null;
  updateClientForm: Partial<CreateClientPayload> = {
    nom: '',
    prenom: '',
    telephone: '',
    macAdresse: '',
    email: '',
    positionGps: '',
    sourceType: 'PROMOTEUR',
    prestataireId: null,
  };
  updateAboForm: {
    profilOffre: string;
    activation: string;
    expiration: string;
    puissanceSignal: number | null;
    commentaire: string;
  } = {
      profilOffre: '',
      activation: '',
      expiration: '',
      puissanceSignal: null,
      commentaire: '',
    };

  showMapPicker = false;
  mapPickerTarget: 'new' | 'update' = 'update';
  locatingGps = false;
  pickerLatInput = '';
  pickerLngInput = '';
  private pickerMap: L.Map | null = null;
  private pickerMarker: L.CircleMarker | null = null;

  showGpsModal = false;
  selectedGpsClient: Client | null = null;

  ngOnInit(): void {
    this.verifierRoleAdmin();
    this.chargerProfilsOffres();
    this.chargerPrestatairesActifs();
    this.chargerTarifsCache();
    this.chargerClients();
  }

  ngOnDestroy(): void {
    if (this.toastTimeout) {
      clearTimeout(this.toastTimeout);
    }
    this.detruireCartePicker();
  }

  retourPagePrecedente(): void {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      this.location.back();
    } else {
      this.router.navigate([this.isAdmin ? '/admin/dashboard' : '/staff/dashboard']);
    }
  }

  private verifierRoleAdmin(): void {
    const rawUser =
      localStorage.getItem('user') ||
      localStorage.getItem('currentUser') ||
      localStorage.getItem('anguissa_user') ||
      localStorage.getItem('auth_user') ||
      sessionStorage.getItem('user');

    const roles: string[] = [];

    if (rawUser) {
      try {
        const parsed = JSON.parse(rawUser) as Record<string, unknown>;
        const singleRole = parsed['role'] ?? parsed['authority'];
        const listRoles = parsed['roles'] ?? parsed['authorities'];

        if (typeof singleRole === 'string') {
          roles.push(singleRole);
        }
        if (Array.isArray(listRoles)) {
          for (const item of listRoles) {
            if (typeof item === 'string') {
              roles.push(item);
            } else if (item && typeof item === 'object') {
              const auth =
                (item as Record<string, unknown>)['authority'] ??
                (item as Record<string, unknown>)['name'];
              if (typeof auth === 'string') {
                roles.push(auth);
              }
            }
          }
        }
      } catch {
        roles.push(rawUser);
      }
    }

    const directRole =
      localStorage.getItem('role') ||
      localStorage.getItem('roles') ||
      sessionStorage.getItem('role') ||
      '';
    if (directRole) {
      roles.push(directRole);
    }

    this.isAdmin = roles.some((r) => {
      const normalized = String(r).toUpperCase();
      return (
        normalized === 'SUPER_ADMIN' ||
        normalized === 'ROLE_SUPER_ADMIN' ||
        normalized === 'ADMIN' ||
        normalized === 'ROLE_ADMIN' ||
        normalized.includes('ADMIN')
      );
    });

    this.isSuperAdmin = roles.some((r) => {
      const normalized = String(r).toUpperCase();
      return normalized === 'SUPER_ADMIN' || normalized === 'ROLE_SUPER_ADMIN';
    });
  }

  private notifierFinanceRefresh(): void {
    this.financeEventService.emitFinanceRefresh();
  }

  private notifierMaterielRefresh(): void {
    this.financeEventService.emitMaterielRefresh();
  }

  @HostListener('window:keydown', ['$event'])
  onWindowKeyDown(event: KeyboardEvent): void {
    if (event.key === 'F5') {
      event.preventDefault();
      this.mettreAJourDepuisMikrotik();
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.renewalModal.visible) {
      this.fermerPopupRenouvellement();
    } else if (this.showMapPicker) {
      this.fermerSelecteurCarte();
    } else if (this.showGpsModal) {
      this.fermerPopupGps();
    } else if (this.showUpdateModal) {
      this.showUpdateModal = false;
    } else if (this.showNewClientModal) {
      this.showNewClientModal = false;
    }
  }

  get hasClientsData(): boolean {
    return this.clients.length > 0;
  }

  private afficherToast(message: string, type: 'success' | 'error' = 'success'): void {
    this.toastMessage = message;
    this.toastType = type;

    if (this.toastTimeout) {
      clearTimeout(this.toastTimeout);
    }

    this.toastTimeout = setTimeout(() => {
      this.clearToast();
    }, 4500);
  }

  clearToast(): void {
    this.toastMessage = '';
    if (this.toastTimeout) {
      clearTimeout(this.toastTimeout);
      this.toastTimeout = null;
    }
  }

  chargerProfilsOffres(): void {
    this.clientService.getUserProfiles().subscribe({
      next: (profiles) => {
        const propres = (profiles ?? [])
          .map((p) => (p ?? '').trim())
          .filter((p) => p.length > 0);
        this.offresDisponibles = Array.from(new Set(propres));
        if (this.offresDisponibles.length > 0 && !this.nouveauClientProfilOffre) {
          this.nouveauClientProfilOffre = this.offresDisponibles[0];
        }
      },
      error: () => {
        this.offresDisponibles = [];
      },
    });
  }

  private extraireTauxDepuisObjet(raw: Record<string, unknown>): number {
    const tauxRaw =
      raw['pourcentageCommission'] ??
      raw['pourcentage_commission'] ??
      raw['commission'] ??
      raw['tauxCommission'] ??
      raw['taux_commission'] ??
      raw['pourcentage'] ??
      raw['taux'] ??
      0;
    const tauxNum = Number(String(tauxRaw).replace('%', '').replace(',', '.').trim());
    return Number.isNaN(tauxNum) ? 0 : tauxNum;
  }

  private normaliserPrestataire(raw: Record<string, unknown>): PrestataireOption {
    const idNum = Number(raw['id'] ?? raw['prestataireId'] ?? raw['prestataire_id'] ?? 0);
    const nomStr = String(raw['nom'] ?? raw['name'] ?? raw['libelle'] ?? '').trim();
    const tauxNum = this.extraireTauxDepuisObjet(raw);
    const actifVal = raw['actif'];

    return {
      id: Number.isNaN(idNum) ? 0 : idNum,
      nom: nomStr,
      pourcentageCommission: tauxNum,
      actif: actifVal === false ? false : true,
    };
  }

  chargerPrestatairesActifs(): void {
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
          .map((item) => this.normaliserPrestataire(item))
          .filter((p) => p.actif !== false);

        if (this.renewalModal.visible) {
          this.recalculerRepartitionRenouvellement();
        }
      },
      error: () => {
        this.prestatairesDisponibles = [];
      },
    });
  }

  private chargerTarifsCache(): void {
    this.http.get<unknown>(`${environment.apiUrl}/finance/tarifs`).subscribe({
      next: (res) => {
        const listeBrute = Array.isArray(res)
          ? res
          : Array.isArray((res as { content?: unknown[] })?.content)
            ? (res as { content: unknown[] }).content
            : Array.isArray((res as { data?: unknown[] })?.data)
              ? (res as { data: unknown[] }).data
              : [];

        this.tarifsCache = listeBrute
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => ({
            profilOffre: String(item['profilOffre'] ?? item['profil_offre'] ?? item['nom'] ?? ''),
            montantFcfa: Number(
              String(
                item['montantFcfa'] ?? item['montant_fcfa'] ?? item['montant'] ?? item['prix'] ?? 0
              ).replace(',', '.')
            ),
          }));

        if (this.renewalModal.visible) {
          this.recalculerRepartitionRenouvellement();
        }
      },
      error: () => {
        this.tarifsCache = [];
      },
    });
  }

  private extrairePrestataireId(client: Client | null): number | null {
    if (!client) {
      return null;
    }
    const c = client as ClientWithMeta;
    const rawId =
      c.prestataireId ??
      c['prestataire_id'] ??
      c['idPrestataire'] ??
      c.prestataire?.id ??
      null;
    if (rawId === null || rawId === undefined || rawId === '') {
      return null;
    }
    const num = Number(rawId);
    return Number.isNaN(num) || num <= 0 ? null : num;
  }

  private extrairePrestataireNom(client: Client | null): string | null {
    if (!client) {
      return null;
    }
    const c = client as ClientWithMeta;
    const directNom =
      c.prestataireNom ??
      c['prestataire_nom'] ??
      c.prestataire?.nom ??
      null;
    if (typeof directNom === 'string' && directNom.trim()) {
      return directNom
        .trim()
        .replace(/^prestataire\s*:\s*/i, '')
        .trim();
    }
    return null;
  }

  private aUnPrestataireRenseigne(client: Client | null): boolean {
    if (!client) {
      return false;
    }
    const c = client as ClientWithMeta;
    const prId = this.extrairePrestataireId(client);
    const prNom = this.extrairePrestataireNom(client);
    return prId !== null || Boolean(prNom) || c.sourceType === 'PRESTATAIRE';
  }

  getLibelleOrigineClient(client: Client): string {
    if (this.aUnPrestataireRenseigne(client)) {
      const nomDirect = this.extrairePrestataireNom(client);
      if (nomDirect) {
        return `Prestataire : ${nomDirect}`;
      }
      const prId = this.extrairePrestataireId(client);
      const found =
        prId !== null
          ? this.prestatairesDisponibles.find((p) => Number(p.id) === Number(prId))
          : undefined;
      return found ? `Prestataire : ${found.nom}` : 'Prestataire';
    }
    return 'Promoteur';
  }

  onSourceTypeChange(cible: 'new' | 'update'): void {
    if (cible === 'new') {
      if (this.newClientForm.sourceType !== 'PRESTATAIRE') {
        this.newClientForm.prestataireId = null;
        this.encaissementDirectPrestataire = false;
        this.materielPrisChezPromoteur = false;
        this.montantAVerserPromoteur = null;
        this.motifMaterielPromoteur = '';
      } else {
        this.encaissementDirectPrestataire = true;
        if (!this.newClientForm.prestataireId && this.prestatairesDisponibles.length > 0) {
          this.newClientForm.prestataireId = this.prestatairesDisponibles[0].id;
        }
      }
    } else if (cible === 'update') {
      if (this.updateClientForm.sourceType !== 'PRESTATAIRE') {
        this.updateClientForm.prestataireId = null;
      } else if (!this.updateClientForm.prestataireId && this.prestatairesDisponibles.length > 0) {
        this.updateClientForm.prestataireId = this.prestatairesDisponibles[0].id;
      }
    }
  }

  private getApercuCalculDetteNouveauClient(): {
    montantOffre: number;
    tauxCommission: number;
    partPromoteurAbo: number;
    montantMateriel: number;
    detteTotalePromoteur: number;
  } {
    const estPrestataire = this.newClientForm.sourceType === 'PRESTATAIRE';
    const profil = (this.nouveauClientProfilOffre ?? '').trim().toLowerCase();
    const tarifMatch = this.tarifsCache.find(
      (t) => (t.profilOffre ?? '').trim().toLowerCase() === profil
    );
    const montantOffre = Math.max(0, Number(tarifMatch?.montantFcfa ?? 0));

    const pr = this.prestatairesDisponibles.find(
      (p) => Number(p.id) === Number(this.newClientForm.prestataireId)
    );
    const tauxCommission = estPrestataire
      ? Math.min(100, Math.max(0, Number(pr?.pourcentageCommission ?? 0)))
      : 0;

    const partPromoteurAbo =
      estPrestataire && this.encaissementDirectPrestataire && montantOffre > 0
        ? Math.round((montantOffre * (100 - tauxCommission)) / 100)
        : 0;

    const rawMontant =
      typeof this.montantAVerserPromoteur === 'string'
        ? this.montantAVerserPromoteur.replace(',', '.').trim()
        : this.montantAVerserPromoteur;
    const montantMateriel =
      estPrestataire && this.materielPrisChezPromoteur && rawMontant !== '' && rawMontant !== null
        ? Math.max(0, Number(rawMontant) || 0)
        : 0;

    return {
      montantOffre,
      tauxCommission,
      partPromoteurAbo,
      montantMateriel,
      detteTotalePromoteur: partPromoteurAbo + montantMateriel,
    };
  }

  private extraireListeClients(data: ClientsApiResponse | null | undefined): Client[] {
    if (!data) {
      return [];
    }
    if (Array.isArray(data)) {
      return data;
    }
    if (Array.isArray(data.content)) {
      return data.content;
    }
    if (Array.isArray(data.data)) {
      return data.data;
    }
    if (Array.isArray(data.clients)) {
      return data.clients;
    }
    return [];
  }

  chargerClients(silent = false, resetFilters = false): void {
    if (!silent) {
      this.loading = true;
    }
    this.errorMessage = '';

    if (resetFilters) {
      this.searchQuery = '';
      this.filtreStatut = 'TOUS';
    }

    this.clientService.getClients().subscribe({
      next: (rawData) => {
        const data = this.extraireListeClients(rawData as ClientsApiResponse);
        this.clients = data.map((c) => {
          const prId = this.extrairePrestataireId(c);
          const prNom = this.extrairePrestataireNom(c);
          const isPr = this.aUnPrestataireRenseigne(c);
          return {
            ...c,
            sourceType: isPr ? 'PRESTATAIRE' : 'PROMOTEUR',
            prestataireId: prId,
            prestataireNom: prNom,
            abonnements: [...(c.abonnements ?? [])],
          } as Client;
        });
        this.appliquerFiltres();
        this.loading = false;
      },
      error: () => {
        this.errorMessage = 'Impossible de charger la liste des clients.';
        this.loading = false;
      },
    });
  }

  importerDepuisMikrotik(): void {
    if (this.hasClientsData || this.importingMikrotik) {
      return;
    }

    this.importingMikrotik = true;
    this.errorMessage = '';

    this.clientService.importFromMikrotik(true).subscribe({
      next: (summary: MikrotikSyncSummary) => {
        this.importingMikrotik = false;
        this.afficherToast(
          `Import MikroTik terminé : ${summary.created ?? 0} créé(s), ${summary.updated ?? 0} mis à jour, ${summary.unchanged ?? 0} inchangé(s) (total : ${summary.totalMikrotikUsers ?? 0}).`,
          'success'
        );
        this.chargerClients(true, true);
        this.notifierFinanceRefresh();
      },
      error: (err) => {
        this.importingMikrotik = false;
        const msg = err?.error?.message || "Échec de l'import des utilisateurs depuis MikroTik.";
        this.afficherToast(msg, 'error');
      },
    });
  }

  mettreAJourDepuisMikrotik(): void {
    if (this.updatingMikrotik) {
      return;
    }

    const confirmed = confirm(
      'La synchronisation supprimera de la base les clients absents de MikroTik. Continuer ?'
    );
    if (!confirmed) {
      return;
    }

    this.updatingMikrotik = true;
    this.errorMessage = '';

    this.clientService.syncFromMikrotik().subscribe({
      next: (summary: MikrotikSyncSummary) => {
        this.updatingMikrotik = false;
        const deletedCount = Number(summary?.deleted ?? summary?.removed ?? 0);
        this.afficherToast(
          `Mise à jour MikroTik terminée : ${summary?.created ?? 0} créé(s), ${summary?.updated ?? 0} mis à jour, ${deletedCount} supprimé(s) absent(s) du MikroTik (total : ${summary?.totalMikrotikUsers ?? 0}).`,
          'success'
        );
        this.chargerClients(false, false);
        this.notifierFinanceRefresh();
      },
      error: (err) => {
        this.updatingMikrotik = false;
        const msg = err?.error?.message || 'Échec de la mise à jour depuis MikroTik.';
        this.afficherToast(msg, 'error');
      },
    });
  }

  supprimerClientComplet(client: Client): void {
    if (!this.isAdmin || !client?.id || this.deletingClientId === client.id) {
      return;
    }

    const nomComplet = `${client.nom ?? ''} ${client.prenom ?? ''}`.trim() || 'ce client';
    const confirmation = confirm(
      `Voulez-vous vraiment supprimer définitivement "${nomComplet}" ?\n` +
      `Il sera supprimé de la base de données ET du MikroTik.`
    );
    if (!confirmation) {
      return;
    }

    this.deletingClientId = client.id;
    const clientId = client.id;

    this.http.delete(`${environment.apiUrl}/clients/${clientId}`).subscribe({
      next: () => {
        this.deletingClientId = null;
        if (this.expandedClientId === clientId) {
          this.expandedClientId = null;
        }
        this.clients = this.clients.filter((c) => c.id !== clientId);
        this.appliquerFiltres();
        this.notifierFinanceRefresh();
        this.notifierMaterielRefresh();
        this.afficherToast(
          `Client "${nomComplet}" supprimé en base et sur le MikroTik.`,
          'success'
        );
        this.chargerClients(false, false);
      },
      error: (err) => {
        this.deletingClientId = null;
        const msg =
          err?.error?.message || 'Erreur lors de la suppression du client en base / MikroTik.';
        this.afficherToast(msg, 'error');
      },
    });
  }

  isClientSuspendu(client: Client): boolean {
    const c = client as unknown as Record<string, unknown>;

    const actif = c['actif'];
    const active = c['active'];
    const enabled = c['enabled'];
    const disabled = c['disabled'];
    const desactive = c['desactive'];

    if (actif === false || actif === 0 || actif === 'false') return true;
    if (active === false || active === 0 || active === 'false') return true;
    if (enabled === false || enabled === 0 || enabled === 'false') return true;
    if (disabled === true || disabled === 1 || disabled === 'true') return true;
    if (desactive === true || desactive === 1 || desactive === 'true') return true;

    const st = String(c['statut'] ?? '').trim().toUpperCase();
    return (
      st === 'SUSPENDU' ||
      st === 'DESACTIVE' ||
      st === 'DÉSACTIVÉ' ||
      st === 'INACTIF' ||
      st === 'DISABLED'
    );
  }

  calculerNouvelleExpirationRenouvellement(
    client: Client,
    abo: Abonnement | null,
    dateRenouvellementMs: number = Date.now()
  ): { nouvelleExpirationIso: string; baseUtilisee: 'EXPIRATION' | 'RENOUVELLEMENT' } {
    const suspendu = this.isClientSuspendu(client);
    const expMs = abo?.expiration ? new Date(abo.expiration).getTime() : NaN;
    const clientEncoreActif = !suspendu && !Number.isNaN(expMs) && expMs > dateRenouvellementMs;

    const baseMs = clientEncoreActif ? expMs : dateRenouvellementMs;
    const nouvelleExpirationMs = baseMs + ClientDashboardComponent.DUREE_CYCLE_MS;

    return {
      nouvelleExpirationIso: new Date(nouvelleExpirationMs).toISOString(),
      baseUtilisee: clientEncoreActif ? 'EXPIRATION' : 'RENOUVELLEMENT',
    };
  }

  basculerSuspensionClient(client: Client): void {
    if (!client.id || this.disablingClientId === client.id) {
      return;
    }

    const suspenduActuellement = this.isClientSuspendu(client);
    const nomComplet = `${client.nom ?? ''} ${client.prenom ?? ''}`.trim() || 'ce client';

    if (!suspenduActuellement) {
      const confirmation = confirm(
        `Voulez-vous vraiment désactiver "${nomComplet}" ?\n` +
        `Le client sera désactivé dans MikroTik et grisé dans la liste.`
      );
      if (!confirmation) {
        return;
      }
    }

    this.disablingClientId = client.id;
    const action$ = suspenduActuellement
      ? this.clientService.activerClient(client.id)
      : this.clientService.desactiverClient(client.id);

    action$.subscribe({
      next: () => {
        this.disablingClientId = null;
        const nouvelEtatActif = suspenduActuellement;

        this.clients = this.clients.map((c) =>
          c.id === client.id
            ? ({
              ...c,
              actif: nouvelEtatActif,
              active: nouvelEtatActif,
              enabled: nouvelEtatActif,
              disabled: !nouvelEtatActif,
              desactive: !nouvelEtatActif,
              statut: nouvelEtatActif ? 'ACTIF' : 'SUSPENDU',
            } as Client)
            : c
        );
        this.appliquerFiltres();
        this.notifierFinanceRefresh();
        this.afficherToast(
          nouvelEtatActif
            ? `Client "${nomComplet}" réactivé avec succès.`
            : `Client "${nomComplet}" désactivé dans MikroTik.`,
          'success'
        );
      },
      error: (err) => {
        this.disablingClientId = null;
        const msg =
          err?.error?.message ||
          (suspenduActuellement
            ? 'Erreur lors de la réactivation du client.'
            : 'Erreur lors de la désactivation du client.');
        this.afficherToast(msg, 'error');
      },
    });
  }

  changerFiltreStatut(nouveauFiltre: 'TOUS' | 'ACTIFS' | 'EXPIRES' | 'DESACTIVES'): void {
    this.filtreStatut = nouveauFiltre;
    this.appliquerFiltres();
  }

  appliquerFiltres(): void {
    const q = this.searchQuery.trim().toLowerCase();

    const listeFiltree = this.clients.filter((c) => {
      const suspendu = this.isClientSuspendu(c);

      if (this.filtreStatut === 'DESACTIVES' && !suspendu) {
        return false;
      }
      if (this.filtreStatut !== 'DESACTIVES' && suspendu && this.filtreStatut !== 'TOUS') {
        return false;
      }

      const statut = this.getStatutAbonnement(c);
      if (this.filtreStatut === 'ACTIFS' && (suspendu || statut.estExpire)) {
        return false;
      }
      if (this.filtreStatut === 'EXPIRES' && (suspendu || !statut.estExpire)) {
        return false;
      }

      if (!q) {
        return true;
      }

      const dernierAbo = statut.dernierAbonnement;
      const origineLabel = this.getLibelleOrigineClient(c).toLowerCase();
      return (
        (c.nom ?? '').toLowerCase().includes(q) ||
        (c.prenom ?? '').toLowerCase().includes(q) ||
        (c.telephone ?? '').toLowerCase().includes(q) ||
        (c.macAdresse ?? '').toLowerCase().includes(q) ||
        (c.email ?? '').toLowerCase().includes(q) ||
        (c.positionGps ?? '').toLowerCase().includes(q) ||
        origineLabel.includes(q) ||
        (dernierAbo?.profilOffre ?? '').toLowerCase().includes(q)
      );
    });

    if (this.triJoursRestants === 'AUCUN') {
      this.filteredClients = listeFiltree;
      return;
    }

    const direction = this.triJoursRestants === 'CROISSANT' ? 1 : -1;
    this.filteredClients = [...listeFiltree].sort((a, b) => {
      const joursA = this.getValeurTriJoursRestants(a);
      const joursB = this.getValeurTriJoursRestants(b);

      if (joursA === null && joursB === null) {
        return 0;
      }
      if (joursA === null) {
        return 1;
      }
      if (joursB === null) {
        return -1;
      }
      if (joursA === joursB) {
        return 0;
      }
      return (joursA - joursB) * direction;
    });
  }

  private getValeurTriJoursRestants(client: Client): number | null {
    if (this.isClientSuspendu(client)) {
      return null;
    }
    const statut = this.getStatutAbonnement(client);
    if (statut.joursRestants === null || Number.isNaN(statut.joursRestants)) {
      return null;
    }
    return Math.max(0, statut.joursRestants);
  }

  toggleHistoriqueClient(client: Client): void {
    if (!client.id) {
      return;
    }

    if (this.expandedClientId === client.id) {
      this.expandedClientId = null;
      return;
    }

    this.expandedClientId = client.id;
    this.chargerHistoriqueClient(client, true, false);
  }

  chargerHistoriqueClient(client: Client, forceRefresh = false, showSuccessToast = false): void {
    if (!client.id) {
      return;
    }

    if (!forceRefresh && client.abonnements && client.abonnements.length > 0) {
      return;
    }

    this.loadingHistoriqueClientId = client.id;
    this.clientService.getAbonnementsByClient(client.id).subscribe({
      next: (abos) => {
        client.abonnements = [...(abos ?? [])];
        this.clients = this.clients.map((c) =>
          c.id === client.id ? { ...c, abonnements: [...(abos ?? [])] } : c
        );
        this.loadingHistoriqueClientId = null;
        this.appliquerFiltres();
        if (showSuccessToast) {
          this.afficherToast("Historique des abonnements actualisé.", 'success');
        }
      },
      error: () => {
        this.loadingHistoriqueClientId = null;
        this.afficherToast("Impossible de charger l'historique des abonnements.", 'error');
      },
    });
  }

  getAbonnementsTries(client: Client): Abonnement[] {
    const liste = [...(client.abonnements ?? [])];
    return liste.sort((a, b) => {
      const dateA = new Date(a.expiration || a.activation || a.dateCreation || 0).getTime();
      const dateB = new Date(b.expiration || b.activation || b.dateCreation || 0).getTime();
      if (dateB !== dateA) {
        return dateB - dateA;
      }
      return (b.id ?? 0) - (a.id ?? 0);
    });
  }

  getDernierAbonnement(client: Client): Abonnement | null {
    const tries = this.getAbonnementsTries(client);
    return tries.length > 0 ? tries[0] : null;
  }

  getStatutPourAbonnement(abo: Abonnement | null): StatutAbonnementInfo {
    if (!abo || (!abo.activation && !abo.expiration)) {
      return {
        libelle: 'Aucun abonnement',
        cssClass: 'row-rouge-vif',
        pourcentageEcoule: null,
        joursRestants: null,
        dernierAbonnement: abo,
        estExpire: true,
      };
    }

    const maintenant = Date.now();
    const expMs = abo.expiration ? new Date(abo.expiration).getTime() : NaN;
    const actMs = abo.activation ? new Date(abo.activation).getTime() : NaN;

    if (!Number.isNaN(expMs) && maintenant >= expMs) {
      return {
        libelle: '0 j restant(s)',
        cssClass: 'row-rouge-vif',
        pourcentageEcoule: 100,
        joursRestants: 0,
        dernierAbonnement: abo,
        estExpire: true,
      };
    }

    let pourcentageEcoule: number | null = null;
    if (!Number.isNaN(actMs) && !Number.isNaN(expMs) && expMs > actMs) {
      const totalCycle = expMs - actMs;
      const ecoule = Math.max(0, maintenant - actMs);
      pourcentageEcoule = Math.min(100, Math.round((ecoule / totalCycle) * 100));
    } else if (!Number.isNaN(expMs)) {
      const debutEstime = expMs - ClientDashboardComponent.DUREE_CYCLE_MS;
      const ecoule = Math.max(0, maintenant - debutEstime);
      pourcentageEcoule = Math.min(
        100,
        Math.round((ecoule / ClientDashboardComponent.DUREE_CYCLE_MS) * 100)
      );
    }

    let joursRestants: number | null = null;
    if (!Number.isNaN(expMs)) {
      const diffMs = Math.max(0, expMs - maintenant);
      joursRestants = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
    }

    const libelleJours = `${joursRestants ?? '?'} j restant(s)`;

    if (joursRestants !== null && joursRestants <= ClientDashboardComponent.SEUIL_ROUGE_CLAIR_JOURS) {
      return {
        libelle: libelleJours,
        cssClass: 'row-rouge-clair',
        pourcentageEcoule,
        joursRestants,
        dernierAbonnement: abo,
        estExpire: false,
      };
    }

    if (
      pourcentageEcoule !== null &&
      pourcentageEcoule >= ClientDashboardComponent.SEUIL_ORANGE_POURCENTAGE
    ) {
      return {
        libelle: libelleJours,
        cssClass: 'row-orange',
        pourcentageEcoule,
        joursRestants,
        dernierAbonnement: abo,
        estExpire: false,
      };
    }

    return {
      libelle: libelleJours,
      cssClass: 'row-vert',
      pourcentageEcoule,
      joursRestants,
      dernierAbonnement: abo,
      estExpire: false,
    };
  }

  getStatutAbonnement(client: Client): StatutAbonnementInfo {
    const dernier = this.getDernierAbonnement(client);
    return this.getStatutPourAbonnement(dernier);
  }

  getRowClass(client: Client): string {
    if (this.isClientSuspendu(client)) {
      return 'row-desactive';
    }
    return this.getStatutAbonnement(client).cssClass;
  }

  getStatutBadgeClass(abo: Abonnement): string {
    return this.getStatutPourAbonnement(abo).cssClass;
  }

  private trouverTauxPrestataireClient(client: Client | null): number {
    if (!client) {
      return 0;
    }
    const c = client as ClientWithMeta;
    const prId = this.extrairePrestataireId(client);

    if (prId !== null) {
      const pr = this.prestatairesDisponibles.find((p) => Number(p.id) === Number(prId));
      if (pr && !Number.isNaN(Number(pr.pourcentageCommission))) {
        return Number(pr.pourcentageCommission);
      }
    }

    const prNom = this.extrairePrestataireNom(client);
    if (prNom) {
      const prByNom = this.prestatairesDisponibles.find(
        (p) => p.nom.trim().toLowerCase() === prNom.trim().toLowerCase()
      );
      if (prByNom && !Number.isNaN(Number(prByNom.pourcentageCommission))) {
        return Number(prByNom.pourcentageCommission);
      }
    }

    const imbrique = c.prestataire;
    if (imbrique && typeof imbrique === 'object') {
      const taux = this.extraireTauxDepuisObjet(imbrique as Record<string, unknown>);
      if (taux > 0) {
        return taux;
      }
    }

    return 0;
  }

  private trouverMontantOffreAbonnement(abo: Abonnement | null): number {
    if (!abo) {
      return 0;
    }
    const aboRecord = abo as unknown as Record<string, unknown>;
    const directVal =
      aboRecord['montantPackage'] ??
      aboRecord['montant_package'] ??
      aboRecord['montantFcfa'] ??
      aboRecord['montant_fcfa'] ??
      aboRecord['montant'];
    const directNum = Number(String(directVal ?? 0).replace(',', '.'));
    if (!Number.isNaN(directNum) && directNum > 0) {
      return directNum;
    }

    const profil = (abo.profilOffre ?? '').trim().toLowerCase();
    if (!profil) {
      return 0;
    }
    const match = this.tarifsCache.find(
      (t) => (t.profilOffre ?? '').trim().toLowerCase() === profil
    );
    const tarifNum = Number(String(match?.montantFcfa ?? 0).replace(',', '.'));
    return Number.isNaN(tarifNum) ? 0 : Math.max(0, tarifNum);
  }

  ouvrirPopupRenouvellement(client: Client, abo: Abonnement | null): void {
    if (!abo?.id) {
      this.afficherToast('Aucun abonnement trouvé à renouveler pour ce client.', 'error');
      return;
    }

    if (!this.aUnPrestataireRenseigne(client)) {
      this.executerRenouvellementPlus30Jours(client, abo, 'VIREMENT_CLIENT');
      return;
    }

    this.chargerTarifsCache();
    this.chargerPrestatairesActifs();

    const prId = this.extrairePrestataireId(client);
    if (prId !== null) {
      this.http
        .get<Record<string, unknown>>(`${environment.apiUrl}/finance/prestataires/${prId}`)
        .subscribe({
          next: (rawPr) => {
            if (rawPr && typeof rawPr === 'object') {
              const normalise = this.normaliserPrestataire(rawPr);
              if (normalise.id > 0) {
                const idx = this.prestatairesDisponibles.findIndex(
                  (p) => Number(p.id) === normalise.id
                );
                if (idx >= 0) {
                  this.prestatairesDisponibles[idx] = {
                    ...this.prestatairesDisponibles[idx],
                    ...normalise,
                  };
                } else {
                  this.prestatairesDisponibles.push(normalise);
                }
                if (this.renewalModal.visible) {
                  this.recalculerRepartitionRenouvellement();
                }
              }
            }
          },
          error: () => {
            // Ignore si endpoint individuel non exposé
          },
        });
    }

    const montant = this.trouverMontantOffreAbonnement(abo);
    const taux = this.trouverTauxPrestataireClient(client);

    this.renewalModal = {
      visible: true,
      client,
      abonnement: abo,
      estClientPrestataire: true,
      modeEncaissement: 'VIREMENT_PRESTATAIRE',
      montantPackage: montant,
      tauxCommission: taux,
      partPromoteurFcfa: Math.round((montant * (100 - taux)) / 100),
      partPrestataireFcfa: Math.round((montant * taux) / 100),
    };

    this.recalculerRepartitionRenouvellement();
  }

  fermerPopupRenouvellement(): void {
    this.renewalModal = {
      ...this.renewalModal,
      visible: false,
      client: null,
      abonnement: null,
      estClientPrestataire: false,
    };
  }

  onModeEncaissementChange(mode: ModeEncaissementRenouvellement): void {
    this.renewalModal.modeEncaissement = mode;
    this.recalculerRepartitionRenouvellement();
  }

  recalculerRepartitionRenouvellement(): void {
    const client = this.renewalModal.client;
    const abo = this.renewalModal.abonnement;
    const montant = Math.max(
      0,
      Number(this.trouverMontantOffreAbonnement(abo) || this.renewalModal.montantPackage || 0)
    );
    const estPrestataire = this.aUnPrestataireRenseigne(client);
    const taux = estPrestataire
      ? Math.min(
        100,
        Math.max(
          0,
          Number(this.trouverTauxPrestataireClient(client) || this.renewalModal.tauxCommission || 0)
        )
      )
      : 0;

    let partPromoteur = montant;
    let partPrestataire = 0;

    if (estPrestataire && this.renewalModal.modeEncaissement === 'VIREMENT_PRESTATAIRE') {
      partPromoteur = Math.round((montant * (100 - taux)) / 100);
      partPrestataire = 0;
    } else if (estPrestataire) {
      partPrestataire = Math.round((montant * taux) / 100);
      partPromoteur = Math.max(0, montant - partPrestataire);
    }

    this.renewalModal = {
      ...this.renewalModal,
      estClientPrestataire: estPrestataire,
      montantPackage: montant,
      tauxCommission: taux,
      partPromoteurFcfa: partPromoteur,
      partPrestataireFcfa: partPrestataire,
    };
  }

  confirmerRenouvellement(): void {
    const client = this.renewalModal.client;
    const abo = this.renewalModal.abonnement;
    if (!client || !abo?.id) {
      return;
    }

    this.recalculerRepartitionRenouvellement();
    const mode = this.renewalModal.modeEncaissement;
    const estPrestataire = this.renewalModal.estClientPrestataire;
    const partPromoteur =
      estPrestataire && mode === 'VIREMENT_PRESTATAIRE'
        ? this.renewalModal.partPromoteurFcfa
        : undefined;
    const partPrestataire =
      estPrestataire && mode === 'VIREMENT_PRESTATAIRE' ? 0 : undefined;

    this.fermerPopupRenouvellement();
    this.executerRenouvellementPlus30Jours(client, abo, mode, partPromoteur, partPrestataire);
  }

  renouvelerPlus30Jours(
    client: Client,
    abo: Abonnement | null,
    modeEncaissement: ModeEncaissementRenouvellement = 'VIREMENT_CLIENT',
    partPromoteurFcfa?: number,
    partPrestataireFcfa?: number
  ): void {
    this.executerRenouvellementPlus30Jours(
      client,
      abo,
      modeEncaissement,
      partPromoteurFcfa,
      partPrestataireFcfa
    );
  }

  private executerRenouvellementPlus30Jours(
    client: Client,
    abo: Abonnement | null,
    modeEncaissement: ModeEncaissementRenouvellement,
    partPromoteurFcfa?: number,
    partPrestataireFcfa?: number
  ): void {
    if (!abo?.id) {
      this.afficherToast('Aucun abonnement trouvé à renouveler pour ce client.', 'error');
      return;
    }

    const maintenantMs = Date.now();
    const { nouvelleExpirationIso, baseUtilisee } = this.calculerNouvelleExpirationRenouvellement(
      client,
      abo,
      maintenantMs
    );
    const activationIso =
      baseUtilisee === 'RENOUVELLEMENT'
        ? new Date(maintenantMs).toISOString()
        : abo.activation ?? new Date(maintenantMs).toISOString();

    const payload: Record<string, unknown> = {
      jours: ClientDashboardComponent.JOURS_RENOUVELLEMENT,
      expiration: nouvelleExpirationIso,
      nouvelleExpiration: nouvelleExpirationIso,
      activation: activationIso,
      baseRenouvellement: baseUtilisee,
      modeEncaissement,
      sourceEncaissement: modeEncaissement,
      virementVenantPrestataire: modeEncaissement === 'VIREMENT_PRESTATAIRE',
    };
    if (partPromoteurFcfa !== undefined) {
      payload['partPromoteurFcfa'] = partPromoteurFcfa;
      payload['partPromoteur'] = partPromoteurFcfa;
    }
    if (partPrestataireFcfa !== undefined) {
      payload['partPrestataireFcfa'] = partPrestataireFcfa;
      payload['partPrestataire'] = partPrestataireFcfa;
    }

    this.renewingAboId = abo.id;
    const aboId = abo.id;

    this.clientService.renouvelerAbonnement30Jours(aboId, payload as { jours: number }).subscribe({
      next: (res: unknown) => {
        const resObj = res as { abonnement?: Abonnement } | null;
        const aboBackend = resObj?.abonnement;

        const backendExpMs = aboBackend?.expiration ? new Date(aboBackend.expiration).getTime() : NaN;
        const cibleExpMs = new Date(nouvelleExpirationIso).getTime();
        const depassementExcessif =
          !Number.isNaN(backendExpMs) && backendExpMs - cibleExpMs > 24 * 60 * 60 * 1000;

        const finaliserEtatEtPersistance = (aboPersiste: Abonnement) => {
          this.renewingAboId = null;
          const suffixeMode =
            modeEncaissement === 'VIREMENT_PRESTATAIRE' && partPromoteurFcfa !== undefined
              ? ` (virement prestataire — part promoteur : ${partPromoteurFcfa} FCFA)`
              : '';
          const baseLibelle =
            baseUtilisee === 'EXPIRATION' ? 'expiration + 30 j' : 'renouvellement + 30 j';
          this.afficherToast(
            `Abonnement renouvelé (${baseLibelle}) pour ${client.nom} ${client.prenom}${suffixeMode}.`,
            'success'
          );

          const appliquerAbonnementLocal = (listeAbos: Abonnement[]): Abonnement[] => {
            if (!aboPersiste?.id) {
              return listeAbos;
            }
            const existe = listeAbos.some((a) => a.id === aboPersiste.id);
            return existe
              ? listeAbos.map((a) => (a.id === aboPersiste.id ? { ...a, ...aboPersiste } : a))
              : [aboPersiste, ...listeAbos];
          };

          const abosTemporaires = appliquerAbonnementLocal(client.abonnements ?? []);
          client.abonnements = abosTemporaires;
          const clientMeta = client as ClientWithMeta;
          clientMeta.disabled = false;
          clientMeta.actif = true;
          clientMeta['active'] = true;
          clientMeta['enabled'] = true;
          clientMeta['desactive'] = false;
          clientMeta['statut'] = 'ACTIF';

          this.clients = this.clients.map((c) =>
            c.id === client.id
              ? ({
                ...c,
                disabled: false,
                actif: true,
                active: true,
                enabled: true,
                desactive: false,
                statut: 'ACTIF',
                abonnements: [...abosTemporaires],
              } as Client)
              : c
          );
          this.appliquerFiltres();
          this.notifierFinanceRefresh();

          if (client.id) {
            this.clientService.getAbonnementsByClient(client.id).subscribe({
              next: (abos) => {
                const propresAbos = [...(abos ?? [])];
                client.abonnements = propresAbos;
                this.clients = this.clients.map((c) =>
                  c.id === client.id
                    ? ({
                      ...c,
                      disabled: false,
                      actif: true,
                      active: true,
                      enabled: true,
                      desactive: false,
                      statut: 'ACTIF',
                      abonnements: propresAbos,
                    } as Client)
                    : c
                );
                this.appliquerFiltres();
                this.notifierFinanceRefresh();
              },
            });
          } else {
            this.chargerClients(true);
          }
        };

        const aboNormalise: Abonnement = {
          ...(aboBackend ?? abo),
          id: aboId,
          profilOffre: aboBackend?.profilOffre ?? abo.profilOffre,
          activation:
            baseUtilisee === 'RENOUVELLEMENT'
              ? activationIso
              : (aboBackend?.activation ?? activationIso),
          expiration:
            !aboBackend?.expiration || depassementExcessif
              ? nouvelleExpirationIso
              : aboBackend.expiration,
          puissanceSignal: aboBackend?.puissanceSignal ?? abo.puissanceSignal,
          commentaire: aboBackend?.commentaire ?? abo.commentaire,
        };

        if (!aboBackend?.expiration || depassementExcessif) {
          this.clientService
            .updateAbonnement(aboId, {
              profilOffre: aboNormalise.profilOffre,
              activation: aboNormalise.activation,
              expiration: nouvelleExpirationIso,
              puissanceSignal: aboNormalise.puissanceSignal,
              commentaire: aboNormalise.commentaire,
            })
            .subscribe({
              next: (updatedAbo) => {
                finaliserEtatEtPersistance({
                  ...aboNormalise,
                  ...(updatedAbo ?? {}),
                  expiration: nouvelleExpirationIso,
                });
              },
              error: () => {
                finaliserEtatEtPersistance(aboNormalise);
              },
            });
        } else {
          finaliserEtatEtPersistance(aboNormalise);
        }
      },
      error: (err) => {
        this.renewingAboId = null;
        this.afficherToast(
          err?.error?.message || "Erreur lors du renouvellement de l'abonnement.",
          'error'
        );
      },
    });
  }

  ouvrirNouveauClient(): void {
    this.chargerProfilsOffres();
    this.chargerPrestatairesActifs();
    this.chargerTarifsCache();
    this.fermerSelecteurCarte();
    this.nouveauClientProfilOffre = this.offresDisponibles[0] ?? '';
    this.encaissementDirectPrestataire = true;
    this.materielPrisChezPromoteur = false;
    this.montantAVerserPromoteur = null;
    this.motifMaterielPromoteur = '';
    this.newClientForm = {
      nom: '',
      prenom: '',
      telephone: '',
      macAdresse: '',
      email: '',
      positionGps: '',
      sourceType: 'PROMOTEUR',
      prestataireId: null,
    };
    this.showNewClientModal = true;
  }

  creerNouveauClient(): void {
    const nom = (this.newClientForm.nom ?? '').trim();
    const prenom = (this.newClientForm.prenom ?? '').trim();
    const telephone = (this.newClientForm.telephone ?? '').trim();

    const champsManquants: string[] = [];
    if (!nom) {
      champsManquants.push('nom');
    }
    if (!prenom) {
      champsManquants.push('prénom');
    }
    if (!telephone) {
      champsManquants.push('téléphone');
    }

    if (champsManquants.length > 0) {
      this.afficherToast(
        `Veuillez renseigner le(s) champ(s) obligatoire(s) : ${champsManquants.join(', ')}.`,
        'error'
      );
      return;
    }

    const estPrestataire = this.newClientForm.sourceType === 'PRESTATAIRE';
    if (estPrestataire && !this.newClientForm.prestataireId) {
      this.afficherToast(
        'Veuillez renseigner le champ obligatoire : prestataire référent.',
        'error'
      );
      return;
    }

    const rawMontant =
      typeof this.montantAVerserPromoteur === 'string'
        ? this.montantAVerserPromoteur.replace(',', '.').trim()
        : this.montantAVerserPromoteur;
    const montantMateriel = rawMontant === '' || rawMontant === null ? 0 : Number(rawMontant);

    if (
      estPrestataire &&
      this.materielPrisChezPromoteur &&
      (!montantMateriel || Number.isNaN(montantMateriel) || montantMateriel <= 0)
    ) {
      this.afficherToast(
        'Veuillez renseigner un montant matériel strictement positif.',
        'error'
      );
      return;
    }

    const aDuMateriel =
      estPrestataire && this.materielPrisChezPromoteur && montantMateriel > 0;
    const nomClient = `${prenom} ${nom}`.trim();
    const profilSelectionne = this.nouveauClientProfilOffre?.trim() || undefined;
    const designationMateriel =
      this.motifMaterielPromoteur.trim() || `Modem (${nomClient})`;

    const materielsPayload: MaterielClientPayload[] = aDuMateriel
      ? [
        {
          designation: designationMateriel,
          quantite: 1,
          prixUnitaire: Math.abs(montantMateriel),
        },
      ]
      : [];

    const apercuDette = this.getApercuCalculDetteNouveauClient();
    const partPromoteurAbonnement = apercuDette.partPromoteurAbo;
    const partPrestataireAbonnement =
      estPrestataire && apercuDette.montantOffre > 0
        ? Math.max(0, apercuDette.montantOffre - partPromoteurAbonnement)
        : 0;
    const detteTotalePromoteur = apercuDette.detteTotalePromoteur;

    const payload: CreateClientAvecMaterielPayload = {
      ...this.newClientForm,
      nom,
      prenom,
      telephone,
      macAdresse: this.newClientForm.macAdresse?.trim() || '',
      email: this.newClientForm.email?.trim() || '',
      positionGps: this.newClientForm.positionGps?.trim() || '',
      sourceType: estPrestataire ? 'PRESTATAIRE' : 'PROMOTEUR',
      prestataireId: estPrestataire ? this.newClientForm.prestataireId : null,
      profilOffre: profilSelectionne,
      encaissementDirectPrestataire: estPrestataire && this.encaissementDirectPrestataire,
      partPromoteurDue: partPromoteurAbonnement,
      detteMaterielle: detteTotalePromoteur > 0 ? detteTotalePromoteur : null,
      materiels: materielsPayload,
    };

    this.clientService.createClient(payload).subscribe({
      next: (createdResponse) => {
        this.showNewClientModal = false;
        this.afficherToast('Client créé avec succès.', 'success');
        this.chargerClients(true);

        const moisCourant = new Date().toISOString().slice(0, 7);
        const prSelectionne = this.prestatairesDisponibles.find(
          (p) => Number(p.id) === Number(payload.prestataireId)
        );
        const createdObj = (createdResponse ?? {}) as { id?: number };
        const nomPrestataire = prSelectionne?.nom ?? `Prestataire #${payload.prestataireId}`;
        const dateNowIso = new Date().toISOString();

        const finaliserNotifications = () => {
          this.financeEventService.notifyClientCreated({
            sourceType: payload.sourceType,
            prestataireId: payload.prestataireId,
            detteMaterielle: payload.detteMaterielle,
            materiels: payload.materiels,
          });
          this.notifierFinanceRefresh();
          this.notifierMaterielRefresh();
        };

        if (estPrestataire && payload.prestataireId) {
          const requetesPersistance = [];

          if (aDuMateriel) {
            requetesPersistance.push(
              this.http
                .post(`${environment.apiUrl}/finance/materiels`, {
                  clientId: createdObj.id ?? null,
                  prestataireId: payload.prestataireId,
                  prestataireNom: nomPrestataire,
                  beneficiaireNom: 'Promoteur',
                  moisComptable: moisCourant,
                  designation: designationMateriel,
                  quantite: 1,
                  prixUnitaireFcfa: Math.abs(montantMateriel),
                  totalFcfa: Math.abs(montantMateriel),
                  rembourse: false,
                  datePrise: dateNowIso,
                })
                .pipe(catchError(() => of(null)))
            );

            requetesPersistance.push(
              this.http
                .post(`${environment.apiUrl}/finance/transits`, {
                  moisComptable: moisCourant,
                  prestataireId: payload.prestataireId,
                  prestataireNom: nomPrestataire,
                  beneficiaireNom: 'Promoteur',
                  clientNom: nomClient,
                  profilOffre: designationMateriel,
                  typeMouvement: 'DETTE_MATERIEL',
                  origineLibelle: 'Matériel pris chez le promoteur',
                  montant: Math.abs(montantMateriel),
                  montantBrutFcfa: Math.abs(montantMateriel),
                  partPromoteurFcfa: Math.abs(montantMateriel),
                  partPrestataireFcfa: -Math.abs(montantMateriel),
                  motif: `Dette matériel (${designationMateriel}) — Client ${nomClient}`,
                  auteur: 'Staff / Admin',
                  dateOperation: dateNowIso,
                })
                .pipe(catchError(() => of(null)))
            );
          }

          if (partPromoteurAbonnement > 0) {
            requetesPersistance.push(
              this.http
                .post(`${environment.apiUrl}/finance/transits`, {
                  moisComptable: moisCourant,
                  prestataireId: payload.prestataireId,
                  prestataireNom: nomPrestataire,
                  beneficiaireNom: 'Promoteur',
                  clientNom: nomClient,
                  profilOffre: profilSelectionne || 'Abonnement',
                  typeMouvement: 'DETTE_PART_PROMOTEUR',
                  origineLibelle: 'Création client partenaire (Encaissement prestataire)',
                  montant: partPromoteurAbonnement,
                  montantBrutFcfa: apercuDette.montantOffre,
                  partPromoteurFcfa: partPromoteurAbonnement,
                  partPrestataireFcfa: partPrestataireAbonnement,
                  motif: `Part promoteur (${100 - apercuDette.tauxCommission}% de ${apercuDette.montantOffre} FCFA) — Client ${nomClient}`,
                  auteur: 'Staff / Admin',
                  dateOperation: dateNowIso,
                })
                .pipe(catchError(() => of(null)))
            );
          }

          if (requetesPersistance.length > 0) {
            forkJoin(requetesPersistance).subscribe(() => {
              finaliserNotifications();
            });
          } else {
            finaliserNotifications();
          }
        } else {
          finaliserNotifications();
        }
      },
      error: (err) => {
        this.afficherToast(err?.error?.message || 'Erreur lors de la création du client.', 'error');
      },
    });
  }

  ouvrirPopupUpdate(client: Client, abo: Abonnement | null): void {
    this.chargerProfilsOffres();
    this.chargerPrestatairesActifs();
    this.updatingClient = client;

    const abonnementsClient = client.abonnements ?? [];
    const aboValide =
      abo && abo.id && abonnementsClient.some((a) => a.id === abo.id) ? abo : null;
    this.updatingAboId = aboValide?.id ?? null;

    this.fermerSelecteurCarte();

    this.updateClientForm = {
      nom: client.nom ?? '',
      prenom: client.prenom ?? '',
      telephone: client.telephone ?? '',
      macAdresse: client.macAdresse ?? '',
      email: client.email ?? '',
      positionGps: client.positionGps ?? '',
      sourceType: client.sourceType === 'PRESTATAIRE' ? 'PRESTATAIRE' : 'PROMOTEUR',
      prestataireId: this.extrairePrestataireId(client),
    };

    const maintenantLocal = this.toDateTimeLocalValue(new Date().toISOString());
    const dans30JoursLocal = this.toDateTimeLocalValue(
      new Date(Date.now() + ClientDashboardComponent.DUREE_CYCLE_MS).toISOString()
    );

    this.updateAboForm = {
      profilOffre: aboValide?.profilOffre ?? this.offresDisponibles[0] ?? '',
      activation: aboValide?.activation
        ? this.toDateTimeLocalValue(aboValide.activation)
        : maintenantLocal,
      expiration: aboValide?.expiration
        ? this.toDateTimeLocalValue(aboValide.expiration)
        : dans30JoursLocal,
      puissanceSignal: aboValide?.puissanceSignal ?? null,
      commentaire: aboValide?.commentaire ?? '',
    };

    this.showUpdateModal = true;
  }

  ouvrirSelecteurCarte(target: 'new' | 'update'): void {
    this.mapPickerTarget = target;
    const raw =
      (target === 'new' ? this.newClientForm.positionGps : this.updateClientForm.positionGps) ?? '';
    const parts = raw
      .trim()
      .split(',')
      .map((p) => p.trim());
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
    const container = document.getElementById('gps-leaflet-picker-map');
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
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        this.pickerLatInput = lat;
        this.pickerLngInput = lng;
        this.synchroniserMarqueurDepuisInputs();
        this.afficherToast('Position GPS actuelle récupérée sur la carte.', 'success');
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
    const formatted = `${lat}, ${lng}`;
    if (this.mapPickerTarget === 'new') {
      this.newClientForm.positionGps = formatted;
    } else {
      this.updateClientForm.positionGps = formatted;
    }
    this.fermerSelecteurCarte();
  }

  sauvegarderMiseAJourComplete(): void {
    if (!this.updatingClient?.id || this.savingUpdate) {
      return;
    }

    const nom = (this.updateClientForm.nom ?? '').trim();
    const prenom = (this.updateClientForm.prenom ?? '').trim();
    const telephone = (this.updateClientForm.telephone ?? '').trim();

    const champsManquants: string[] = [];
    if (!nom) {
      champsManquants.push('nom');
    }
    if (!prenom) {
      champsManquants.push('prénom');
    }
    if (!telephone) {
      champsManquants.push('téléphone');
    }

    if (champsManquants.length > 0) {
      this.afficherToast(
        `Veuillez renseigner le(s) champ(s) obligatoire(s) : ${champsManquants.join(', ')}.`,
        'error'
      );
      return;
    }

    if (this.updateClientForm.sourceType === 'PRESTATAIRE' && !this.updateClientForm.prestataireId) {
      this.afficherToast(
        'Veuillez renseigner le champ obligatoire : prestataire référent.',
        'error'
      );
      return;
    }

    this.savingUpdate = true;
    const clientId = this.updatingClient.id;
    const clientRef = this.updatingClient;

    const clientPayload: Partial<CreateClientPayload> = {
      nom,
      prenom,
      telephone,
      macAdresse: (this.updateClientForm.macAdresse ?? '').trim(),
      email: (this.updateClientForm.email ?? '').trim(),
      positionGps: (this.updateClientForm.positionGps ?? '').trim(),
      sourceType: this.updateClientForm.sourceType === 'PRESTATAIRE' ? 'PRESTATAIRE' : 'PROMOTEUR',
      prestataireId:
        this.updateClientForm.sourceType === 'PRESTATAIRE'
          ? this.updateClientForm.prestataireId
          : null,
    };

    const aboPayload: Abonnement = {
      profilOffre: (this.updateAboForm.profilOffre ?? '').trim(),
      activation: this.fromDateTimeLocalValue(this.updateAboForm.activation) ?? undefined,
      expiration: this.fromDateTimeLocalValue(this.updateAboForm.expiration) ?? undefined,
      puissanceSignal: this.updateAboForm.puissanceSignal,
      commentaire: (this.updateAboForm.commentaire ?? '').trim(),
    };

    this.clientService.updateClient(clientId, clientPayload).subscribe({
      next: (updatedClient) => {
        Object.assign(clientRef, updatedClient ?? clientPayload);

        const aboRequest$ = this.updatingAboId
          ? this.clientService.updateAbonnement(this.updatingAboId, aboPayload)
          : this.clientService.createAbonnement(clientId, aboPayload);

        aboRequest$.subscribe({
          next: () => {
            this.savingUpdate = false;
            this.showUpdateModal = false;
            this.afficherToast('Client et abonnement mis à jour avec succès.', 'success');
            this.notifierFinanceRefresh();
            this.notifierMaterielRefresh();
            this.clientService.getAbonnementsByClient(clientId).subscribe({
              next: (abos) => {
                clientRef.abonnements = [...(abos ?? [])];
                this.clients = this.clients.map((c) =>
                  c.id === clientId
                    ? { ...c, ...(updatedClient ?? clientPayload), abonnements: [...(abos ?? [])] }
                    : c
                );
                this.appliquerFiltres();
              },
              error: () => this.chargerClients(true),
            });
          },
          error: (err) => {
            this.savingUpdate = false;
            const detail =
              err?.status === 404
                ? `Endpoint abonnement introuvable (${err?.url ?? 'PUT /api/abonnements/...'}).`
                : err?.error?.message ||
                "Client mis à jour, mais erreur lors de l'enregistrement de l'abonnement.";
            this.afficherToast(detail, 'error');
            this.chargerClients(true);
            this.notifierFinanceRefresh();
          },
        });
      },
      error: (err) => {
        this.savingUpdate = false;
        this.afficherToast(
          err?.error?.message || 'Erreur lors de la mise à jour du client.',
          'error'
        );
      },
    });
  }

  supprimerAbonnement(client: Client, abonnementId?: number): void {
    if (!abonnementId) {
      return;
    }

    this.clientService.deleteAbonnement(abonnementId).subscribe({
      next: () => {
        client.abonnements = (client.abonnements ?? []).filter((a) => a.id !== abonnementId);
        this.afficherToast('Abonnement supprimé.', 'success');
        this.appliquerFiltres();
        this.notifierFinanceRefresh();
      },
      error: () => {
        this.afficherToast("Erreur lors de la suppression de l'abonnement.", 'error');
      },
    });
  }

  ouvrirPopupGps(client: Client, event?: Event): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    const raw = (client.positionGps ?? '').trim();
    if (!raw) {
      return;
    }
    this.selectedGpsClient = client;
    this.showGpsModal = true;
  }

  fermerPopupGps(): void {
    this.showGpsModal = false;
    this.selectedGpsClient = null;
  }

  ouvrirCoordonneesDansGoogleMaps(
    lat?: string | null,
    lng?: string | null,
    event?: Event
  ): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    const cleanLat = (lat ?? '').trim();
    const cleanLng = (lng ?? '').trim();
    const query = cleanLat && cleanLng ? `${cleanLat}, ${cleanLng}` : cleanLat || cleanLng;
    this.ouvrirPositionDansGoogleMaps(query);
  }

  ouvrirPositionDansGoogleMaps(positionGps?: string | null, event?: Event): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    const query = (positionGps ?? '').trim();
    if (!query) {
      this.afficherToast('Aucune coordonnée GPS à ouvrir dans Google Maps.', 'error');
      return;
    }
    window.open(this.getGoogleMapsUrl(query), '_blank', 'noopener,noreferrer');
  }

  getGoogleMapsUrl(positionGps?: string | null): string {
    const query = encodeURIComponent((positionGps ?? '').trim());
    return `https://www.google.com/maps/search/?api=1&query=${query}`;
  }

  getEmbedMapUrl(positionGps?: string | null): SafeResourceUrl {
    const query = encodeURIComponent((positionGps ?? '').trim());
    const url = `https://maps.google.com/maps?q=${query}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  }

  private toDateTimeLocalValue(isoOrDateStr: string): string {
    const date = new Date(isoOrDateStr);
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    const offsetMs = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
  }

  trackByClientId(_index: number, client: any): number | string {
    return client?.id ?? _index;
  }

  trackByAbonnementId(_index: number, abo: any): number | string {
    return abo?.id ?? _index;
  }
  get hasActiveFilter(): boolean {
    return (
      this.searchQuery.trim().length > 0 ||
      this.filtreStatut !== 'TOUS' ||
      this.triJoursRestants !== 'AUCUN'
    );
  }

  reinitialiserFiltres(): void {
    this.searchQuery = '';
    this.filtreStatut = 'TOUS';
    this.triJoursRestants = 'AUCUN';
    this.appliquerFiltres();
  }

  private fromDateTimeLocalValue(localStr: string): string | null {
    if (!localStr || !localStr.trim()) {
      return null;
    }
    const date = new Date(localStr);
    if (Number.isNaN(date.getTime())) {
      return null;
    }
    return date.toISOString();
  }
}