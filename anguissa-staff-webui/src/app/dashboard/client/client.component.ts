import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import {
  Abonnement,
  Client,
  StatutAbonnementInfo,
} from '../../models/client-abonnement.model';
import { ClientAbonnementService } from '../../services/client-abonnement.service';

@Component({
  selector: 'app-client-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './client.component.html',
  styleUrls: ['./client.component.scss'],
})
export class ClientDashboardComponent implements OnInit, OnDestroy {
  private readonly api = inject(ClientAbonnementService);
  private readonly http = inject(HttpClient);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly dureeCycleJours = 30;
  private readonly msParJour = 1000 * 60 * 60 * 24;
  private readonly toastDurationMs = 5000;
  private toastTimeoutId: ReturnType<typeof setTimeout> | null = null;

  @ViewChild('gpsMapContainer')
  set gpsMapContainer(el: ElementRef<HTMLElement> | undefined) {
    if (el && this.showGpsModal && this.parsedGpsCoords) {
      setTimeout(
        () => this.initLeafletMap(el.nativeElement, this.parsedGpsCoords!.lat, this.parsedGpsCoords!.lng),
        0
      );
    }
  }

  offresDisponibles: string[] = ['Starter', 'Medium', 'Large', 'Extra-Large'];

  clients: Client[] = [];
  filteredClients: Client[] = [];
  searchQuery = '';
  filtreStatut: 'TOUS' | 'ACTIFS' | 'EXPIRES' = 'TOUS';
  triJoursRestants: 'AUCUN' | 'CROISSANT' | 'DECROISSANT' = 'AUCUN';
  loading = false;
  errorMessage = '';

  toastMessage = '';
  toastType: 'success' | 'error' = 'success';

  expandedClientId: number | null = null;
  loadingHistoriqueClientId: number | null = null;
  disablingClientId: number | null = null;

  showGpsModal = false;
  selectedGpsClient: Client | null = null;
  gpsCoordsValides = false;
  private parsedGpsCoords: { lat: number; lng: number } | null = null;
  private leafletMapInstance: any = null;

  showClientModal = false;
  editingClientId: number | null = null;
  clientForm: Client = this.resetClientForm();
  nouveauClientProfilOffre = 'Starter';

  showAboModal = false;
  selectedClientForAbo: Client | null = null;
  editingAboId: number | null = null;
  aboForm: Abonnement = this.resetAboForm();
  renewingAboId: number | null = null;

  notifier(type: 'success' | 'error', message: string): void {
    this.toastType = type;
    this.toastMessage = message;
    if (type === 'error') {
      this.errorMessage = message;
    } else {
      this.errorMessage = '';
    }

    if (this.toastTimeoutId !== null) {
      clearTimeout(this.toastTimeoutId);
    }

    this.toastTimeoutId = setTimeout(() => {
      this.clearToast();
    }, this.toastDurationMs);
  }

  clearToast(): void {
    if (this.toastTimeoutId !== null) {
      clearTimeout(this.toastTimeoutId);
      this.toastTimeoutId = null;
    }
    this.toastMessage = '';
    this.errorMessage = '';
  }

  isClientSuspendu(client: Client): boolean {
    return Boolean(client.desactive);
  }

  ouvrirPopupGps(client: Client, event?: Event): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    const raw = client.positionGps?.trim();
    if (!raw) {
      return;
    }
    this.destroyLeafletMap();
    this.selectedGpsClient = client;
    const coords = this.parseCoordinates(raw);
    this.parsedGpsCoords = coords;
    this.gpsCoordsValides = Boolean(coords);
    this.showGpsModal = true;
  }

  fermerPopupGps(): void {
    this.destroyLeafletMap();
    this.showGpsModal = false;
    this.selectedGpsClient = null;
    this.parsedGpsCoords = null;
    this.gpsCoordsValides = false;
  }

  getGoogleMapsUrl(coords?: string | null): string {
    const query = encodeURIComponent((coords ?? '').trim());
    return `https://www.google.com/maps/search/?api=1&query=${query}`;
  }

  getFallbackMapUrl(coords?: string | null): SafeResourceUrl {
    const query = encodeURIComponent((coords ?? '').trim());
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://maps.google.com/maps?q=${query}&t=&z=16&ie=UTF8&iwloc=&output=embed`
    );
  }

  private parseCoordinates(raw: string): { lat: number; lng: number } | null {
    const matches = raw.match(/-?\d+(?:\.\d+)?/g);
    if (!matches || matches.length < 2) {
      return null;
    }
    const lat = Number.parseFloat(matches[0]);
    const lng = Number.parseFloat(matches[1]);
    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return null;
    }
    return { lat, lng };
  }

  private async initLeafletMap(container: HTMLElement, lat: number, lng: number): Promise<void> {
    try {
      await this.loadLeafletAssets();
      const L = (window as any).L;
      if (!L || !container) {
        return;
      }
      this.destroyLeafletMap();
      const map = L.map(container).setView([lat, lng], 16);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
      }).addTo(map);
      const label = `${this.selectedGpsClient?.nom ?? ''} ${this.selectedGpsClient?.prenom ?? ''}`.trim();
      L.marker([lat, lng])
        .addTo(map)
        .bindPopup(label ? `${label} (${lat}, ${lng})` : `${lat}, ${lng}`)
        .openPopup();
      this.leafletMapInstance = map;
      setTimeout(() => map.invalidateSize(), 50);
    } catch {
      this.gpsCoordsValides = false;
    }
  }

  private loadLeafletAssets(): Promise<void> {
    if ((window as any).L) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      if (!document.getElementById('leaflet-css')) {
        const link = document.createElement('link');
        link.id = 'leaflet-css';
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);
      }

      const existingScript = document.getElementById('leaflet-js') as HTMLScriptElement | null;
      if (existingScript) {
        existingScript.addEventListener('load', () => resolve());
        existingScript.addEventListener('error', () => reject());
        return;
      }

      const script = document.createElement('script');
      script.id = 'leaflet-js';
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject();
      document.body.appendChild(script);
    });
  }

  private destroyLeafletMap(): void {
    if (this.leafletMapInstance) {
      this.leafletMapInstance.remove();
      this.leafletMapInstance = null;
    }
  }

  ngOnDestroy(): void {
    this.clearToast();
    this.destroyLeafletMap();
  }

  ngOnInit(): void {
    this.chargerProfilsMikrotik(false);
    this.chargerDonnees(false);
  }

  chargerProfilsMikrotik(notifySuccess = false): void {
    this.api.getUserProfiles().subscribe({
      next: (profiles) => {
        if (Array.isArray(profiles) && profiles.length > 0) {
          this.offresDisponibles = profiles;
          if (!this.offresDisponibles.includes(this.nouveauClientProfilOffre)) {
            this.nouveauClientProfilOffre = this.offresDisponibles[0];
          }
          if (notifySuccess) {
            this.notifier('success', 'Profils Hotspot MikroTik chargés avec succès.');
          }
        }
      },
      error: (err) => {
        console.warn('Utilisation des profils par défaut :', err);
        this.notifier('error', 'Impossible de récupérer les profils MikroTik (profils par défaut utilisés).');
      },
    });
  }

  chargerDonnees(notifySuccess = false): void {
    this.loading = true;
    this.errorMessage = '';

    this.api.getClients().subscribe({
      next: (clients) => {
        const anciensEtats = new Map<number, boolean>();
        this.clients.forEach((c) => {
          if (c.id && c.desactive !== undefined) {
            anciensEtats.set(c.id, Boolean(c.desactive));
          }
        });

        this.clients = clients.map((c) => ({
          ...c,
          desactive:
            c.desactive !== undefined
              ? Boolean(c.desactive)
              : c.id
                ? Boolean(anciensEtats.get(c.id))
                : false,
        }));

        this.clients.forEach((client) => {
          if (client.id && (!client.abonnements || client.abonnements.length === 0)) {
            this.api.getAbonnementsByClient(client.id).subscribe({
              next: (abos) => {
                client.abonnements = abos;
                this.appliquerFiltres();
              },
              error: () => {
                client.abonnements = [];
                this.appliquerFiltres();
                this.notifier('error', `Échec du chargement des abonnements de ${client.nom}.`);
              },
            });
          }
        });

        this.appliquerFiltres();
        this.loading = false;
        if (notifySuccess) {
          this.notifier('success', 'Liste des clients actualisée.');
        }
      },
      error: (err) => {
        console.error(err);
        this.loading = false;
        this.notifier('error', 'Impossible de charger la liste des clients.');
      },
    });
  }

  toggleHistorique(client: Client): void {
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

  chargerHistoriqueClient(client: Client, showSpinner = false, notifySuccess = false): void {
    if (!client.id) {
      return;
    }
    if (showSpinner) {
      this.loadingHistoriqueClientId = client.id;
    }

    this.api.getAbonnementsByClient(client.id).subscribe({
      next: (abos) => {
        client.abonnements = abos;
        this.loadingHistoriqueClientId = null;
        this.appliquerFiltres();
        if (notifySuccess) {
          this.notifier('success', `Historique de ${client.nom} ${client.prenom} actualisé.`);
        }
      },
      error: (err) => {
        console.error('Erreur chargement historique abonnements', err);
        this.loadingHistoriqueClientId = null;
        this.notifier('error', 'Échec du chargement de l’historique des abonnements.');
      },
    });
  }

  getAbonnementsTries(client: Client): Abonnement[] {
    const abos = client.abonnements ?? [];
    return [...abos].sort((a, b) => {
      const dateA = this.parseDateMs(a.expiration || a.dateCreation || a.activation);
      const dateB = this.parseDateMs(b.expiration || b.dateCreation || b.activation);
      return dateB - dateA;
    });
  }

  appliquerFiltres(): void {
    const q = this.searchQuery.trim().toLowerCase();

    const resultats = this.clients.filter((c) => {
      const dernierAbo = this.getDernierAbonnement(c);
      const matchText =
        !q ||
        c.nom.toLowerCase().includes(q) ||
        c.prenom.toLowerCase().includes(q) ||
        c.telephone.toLowerCase().includes(q) ||
        (c.macAdresse && c.macAdresse.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q)) ||
        (c.positionGps && c.positionGps.toLowerCase().includes(q)) ||
        (dernierAbo?.profilOffre && dernierAbo.profilOffre.toLowerCase().includes(q));

      if (!matchText) {
        return false;
      }

      const statut = this.getStatutAbonnement(c);
      if (this.filtreStatut === 'ACTIFS') {
        return statut.code !== 'ROUGE_VIF';
      }
      if (this.filtreStatut === 'EXPIRES') {
        return statut.code === 'ROUGE_VIF';
      }
      return true;
    });

    if (this.triJoursRestants !== 'AUCUN') {
      resultats.sort((a, b) => {
        const diffJours = this.getValeurTriJours(a) - this.getValeurTriJours(b);
        if (diffJours !== 0) {
          return this.triJoursRestants === 'CROISSANT' ? diffJours : -diffJours;
        }
        const expA = this.getExpirationMsClient(a);
        const expB = this.getExpirationMsClient(b);
        return this.triJoursRestants === 'CROISSANT' ? expA - expB : expB - expA;
      });
    }

    this.filteredClients = resultats;
  }

  private getValeurTriJours(client: Client): number {
    if (this.isClientSuspendu(client)) {
      return this.triJoursRestants === 'CROISSANT' ? Number.MAX_SAFE_INTEGER : Number.MIN_SAFE_INTEGER;
    }
    return this.getStatutAbonnement(client).joursRestants ?? 0;
  }

  private getExpirationMsClient(client: Client): number {
    if (this.isClientSuspendu(client)) {
      return this.triJoursRestants === 'CROISSANT' ? Number.MAX_SAFE_INTEGER : Number.MIN_SAFE_INTEGER;
    }
    const exp = this.getDernierAbonnement(client)?.expiration;
    const ms = this.parseDateMs(exp);
    return Number.isNaN(ms) ? 0 : ms;
  }

  getDernierAbonnement(client: Client): Abonnement | null {
    const abos = client.abonnements ?? [];
    if (abos.length === 0) {
      return null;
    }
    return [...abos].sort((a, b) => {
      const dateA = this.parseDateMs(a.expiration || a.activation || a.dateCreation);
      const dateB = this.parseDateMs(b.expiration || b.activation || b.dateCreation);
      return dateB - dateA;
    })[0];
  }

  getStatutAbonnement(client: Client): StatutAbonnementInfo {
    return this.getStatutPourAbonnement(this.getDernierAbonnement(client));
  }

  getStatutPourAbonnement(abo: Abonnement | null): StatutAbonnementInfo {
    const now = Date.now();

    if (!abo || !abo.expiration) {
      return {
        code: 'ROUGE_VIF',
        libelle: '0 jrs restant',
        joursRestants: 0,
        pourcentageEcoule: null,
        dernierAbonnement: abo,
      };
    }

    const end = this.parseDateMs(abo.expiration);
    if (Number.isNaN(end)) {
      return {
        code: 'ROUGE_VIF',
        libelle: '0 jrs restant',
        joursRestants: 0,
        pourcentageEcoule: null,
        dernierAbonnement: abo,
      };
    }

    const activationMs = abo.activation ? this.parseDateMs(abo.activation) : NaN;
    const defaultStart = end - this.dureeCycleJours * this.msParJour;
    const start =
      !Number.isNaN(activationMs) && activationMs < end ? activationMs : defaultStart;
    const dureeTotale = Math.max(this.msParJour, end - start);

    const diffMs = end - now;
    const joursRestants = diffMs > 0 ? Math.ceil(diffMs / this.msParJour) : 0;
    const ecouleMs = Math.min(Math.max(now - start, 0), dureeTotale);
    const pourcentageEcoule = Math.round((ecouleMs / dureeTotale) * 100);

    const libelleJours = `${joursRestants} jrs restant`;

    if (diffMs <= 0 || joursRestants <= 0) {
      return {
        code: 'ROUGE_VIF',
        libelle: '0 jrs restant',
        joursRestants: 0,
        pourcentageEcoule: 100,
        dernierAbonnement: abo,
      };
    }

    if (joursRestants <= 3) {
      return {
        code: 'ROUGE_CLAIR',
        libelle: libelleJours,
        joursRestants,
        pourcentageEcoule,
        dernierAbonnement: abo,
      };
    }

    if (pourcentageEcoule >= 50) {
      return {
        code: 'ORANGE',
        libelle: libelleJours,
        joursRestants,
        pourcentageEcoule,
        dernierAbonnement: abo,
      };
    }

    return {
      code: 'VERT',
      libelle: libelleJours,
      joursRestants,
      pourcentageEcoule,
      dernierAbonnement: abo,
    };
  }

  getRowClass(client: Client): string {
    if (this.isClientSuspendu(client)) {
      return 'row-desactive';
    }
    const code = this.getStatutAbonnement(client).code;
    switch (code) {
      case 'VERT':
        return 'row-vert';
      case 'ORANGE':
        return 'row-orange';
      case 'ROUGE_CLAIR':
        return 'row-rouge-clair';
      case 'ROUGE_VIF':
      default:
        return 'row-rouge-vif';
    }
  }

  getStatutBadgeClass(abo: Abonnement): string {
    const code = this.getStatutPourAbonnement(abo).code;
    switch (code) {
      case 'VERT':
        return 'pill-vert';
      case 'ORANGE':
        return 'pill-orange';
      case 'ROUGE_CLAIR':
        return 'pill-rouge-clair';
      case 'ROUGE_VIF':
      default:
        return 'pill-rouge-vif';
    }
  }

  basculerSuspensionClient(client: Client): void {
    if (!client.id || this.disablingClientId === client.id) {
      return;
    }

    const estSuspendu = this.isClientSuspendu(client);
    const messageConfirm = estSuspendu
      ? `Réactiver l'accès MikroTik de ${client.nom} ${client.prenom} (sans modifier l'abonnement) ?`
      : `Suspendre temporairement ${client.nom} ${client.prenom} sur MikroTik (sans modifier l'abonnement) ?`;

    if (!confirm(messageConfirm)) {
      return;
    }

    this.errorMessage = '';
    this.disablingClientId = client.id;

    const action$ = estSuspendu
      ? this.api.activerClient(client.id)
      : this.api.desactiverClient(client.id);

    action$.subscribe({
      next: () => {
        client.desactive = !estSuspendu;
        this.disablingClientId = null;
        this.appliquerFiltres();
        this.notifier(
          'success',
          estSuspendu
            ? `Accès MikroTik réactivé pour ${client.nom} ${client.prenom}.`
            : `Accès MikroTik suspendu pour ${client.nom} ${client.prenom}.`
        );
      },
      error: (err) => {
        console.error('Erreur changement suspension MikroTik', err);
        this.disablingClientId = null;
        this.notifier(
          'error',
          estSuspendu
            ? 'Échec de la réactivation côté MikroTik.'
            : 'Échec de la suspension côté MikroTik.'
        );
      },
    });
  }

  ouvrirNouveauClient(): void {
    this.editingClientId = null;
    this.clientForm = this.resetClientForm();
    this.nouveauClientProfilOffre = this.offresDisponibles[0] ?? 'Starter';
    this.chargerProfilsMikrotik(false);
    this.showClientModal = true;
  }

  ouvrirEditionClient(client: Client): void {
    if (this.isClientSuspendu(client)) {
      return;
    }
    this.editingClientId = client.id ?? null;
    this.clientForm = {
      nom: client.nom,
      prenom: client.prenom,
      positionGps: client.positionGps ?? '',
      email: client.email ?? '',
      telephone: client.telephone,
      macAdresse: client.macAdresse ?? '',
    };
    this.showClientModal = true;
  }

  sauvegarderClient(): void {
    const payload: Client & { profilOffre?: string } = {
      ...this.clientForm,
      macAdresse: this.clientForm.macAdresse?.trim()
        ? this.clientForm.macAdresse.trim().toUpperCase()
        : null,
      ...(!this.editingClientId ? { profilOffre: this.nouveauClientProfilOffre } : {}),
    };

    if (this.editingClientId) {
      this.api.updateClient(this.editingClientId, payload).subscribe({
        next: () => {
          this.showClientModal = false;
          this.chargerDonnees(false);
          this.notifier('success', 'Client mis à jour avec succès.');
        },
        error: (err) => {
          console.error('Erreur mise à jour client', err);
          this.notifier('error', 'Échec de la mise à jour du client.');
        },
      });
    } else {
      this.api.createClient(payload).subscribe({
        next: () => {
          this.showClientModal = false;
          this.chargerDonnees(false);
          this.notifier('success', 'Nouveau client créé avec succès.');
        },
        error: (err) => {
          console.error('Erreur création client', err);
          this.notifier('error', 'Échec de la création du client.');
        },
      });
    }
  }

  supprimerClient(client: Client): void {
    if (!client.id || this.isClientSuspendu(client)) {
      return;
    }
    if (!confirm(`Supprimer le client ${client.prenom} ${client.nom} et tous ses abonnements ?`)) {
      return;
    }
    this.api.deleteClient(client.id).subscribe({
      next: () => {
        if (this.expandedClientId === client.id) {
          this.expandedClientId = null;
        }
        this.chargerDonnees(false);
        this.notifier('success', `Client ${client.prenom} ${client.nom} supprimé.`);
      },
      error: (err) => {
        console.error('Erreur suppression client', err);
        this.notifier('error', 'Échec de la suppression du client.');
      },
    });
  }

  ouvrirNouvelAbonnement(client: Client): void {
    if (this.isClientSuspendu(client)) {
      return;
    }
    this.selectedClientForAbo = client;
    this.editingAboId = null;
    const nowIso = this.toInputDateTime(new Date());
    const plus30Jours = this.toInputDateTime(
      new Date(Date.now() + this.dureeCycleJours * this.msParJour)
    );
    const dernierOffre = this.getDernierAbonnement(client)?.profilOffre ?? this.offresDisponibles[0] ?? 'Starter';
    this.aboForm = {
      activation: nowIso,
      expiration: plus30Jours,
      profilOffre: this.offresDisponibles.includes(dernierOffre)
        ? dernierOffre
        : (this.offresDisponibles[0] ?? 'Starter'),
      commentaire: '',
      puissanceSignal: null,
    };
    this.showAboModal = true;
  }

  ouvrirEditionAbonnement(client: Client, abo: Abonnement): void {
    if (this.isClientSuspendu(client)) {
      return;
    }
    this.selectedClientForAbo = client;
    this.editingAboId = abo.id ?? null;
    const offreCourante = abo.profilOffre ?? this.offresDisponibles[0] ?? 'Starter';
    this.aboForm = {
      id: abo.id,
      activation: abo.activation ? this.toInputDateTime(new Date(this.parseDateMs(abo.activation))) : null,
      expiration: abo.expiration ? this.toInputDateTime(new Date(this.parseDateMs(abo.expiration))) : null,
      profilOffre: this.offresDisponibles.includes(offreCourante)
        ? offreCourante
        : (this.offresDisponibles[0] ?? 'Starter'),
      commentaire: abo.commentaire ?? '',
      puissanceSignal: abo.puissanceSignal ?? null,
    };
    this.showAboModal = true;
  }

  sauvegarderAbonnement(): void {
    if (!this.selectedClientForAbo?.id) {
      return;
    }

    const payload: Abonnement = {
      activation: this.aboForm.activation || null,
      expiration: this.aboForm.expiration || null,
      profilOffre: this.aboForm.profilOffre?.trim() || this.offresDisponibles[0] || 'Starter',
      commentaire: this.aboForm.commentaire?.trim() || null,
      puissanceSignal: this.aboForm.puissanceSignal,
    };

    if (this.editingAboId) {
      this.api.updateAbonnement(this.editingAboId, payload).subscribe({
        next: () => {
          this.showAboModal = false;
          this.chargerDonnees(false);
          this.notifier('success', 'Abonnement mis à jour avec succès.');
        },
        error: (err) => {
          console.error('Erreur mise à jour abonnement', err);
          this.notifier('error', 'Échec de la mise à jour de l’abonnement.');
        },
      });
    } else {
      this.api.createAbonnement(this.selectedClientForAbo.id, payload).subscribe({
        next: () => {
          this.showAboModal = false;
          this.chargerDonnees(false);
          this.notifier('success', 'Nouvel abonnement créé avec succès.');
        },
        error: (err) => {
          console.error('Erreur création abonnement', err);
          this.notifier('error', 'Échec de la création de l’abonnement.');
        },
      });
    }
  }

  renouvelerPlus30Jours(client: Client, abo: Abonnement | null): void {
    if (!abo?.id || this.renewingAboId === abo.id || this.isClientSuspendu(client)) {
      return;
    }

    const confirmation = confirm(
      `Renouveler l'abonnement (${abo.profilOffre || 'Offre'}) de ${client.nom} ${client.prenom} de +30 jours ?`
    );
    if (!confirmation) {
      return;
    }

    this.errorMessage = '';
    this.renewingAboId = abo.id;

    this.api.renouvelerAbonnement30Jours(abo.id).subscribe({
      next: () => {
        this.renewingAboId = null;
        this.chargerDonnees(false);
        if (this.expandedClientId === client.id) {
          this.chargerHistoriqueClient(client, false, false);
        }
        this.notifier('success', `Abonnement de ${client.nom} ${client.prenom} renouvelé (+30 jours).`);
      },
      error: (err) => {
        console.error('Erreur renouvellement +30 jours :', err);
        this.renewingAboId = null;
        this.notifier('error', 'Échec du renouvellement +30 jours / mise à jour MikroTik ou WAHA.');
      },
    });
  }

  supprimerAbonnement(client: Client, aboId?: number): void {
    if (!aboId || this.isClientSuspendu(client)) {
      return;
    }
    if (!confirm('Supprimer cet abonnement ?')) {
      return;
    }
    this.api.deleteAbonnement(aboId).subscribe({
      next: () => {
        this.chargerDonnees(false);
        this.notifier('success', 'Abonnement supprimé avec succès.');
      },
      error: (err) => {
        console.error('Erreur suppression abonnement', err);
        this.notifier('error', 'Échec de la suppression de l’abonnement.');
      },
    });
  }

  private parseDateMs(value?: string | Date | null): number {
    if (!value) {
      return NaN;
    }
    if (value instanceof Date) {
      return value.getTime();
    }
    const trimmed = value.trim();
    if (!trimmed) {
      return NaN;
    }
    const parsed = Date.parse(trimmed);
    return Number.isNaN(parsed) ? NaN : parsed;
  }

  private resetClientForm(): Client {
    return {
      nom: '',
      prenom: '',
      positionGps: '',
      email: '',
      telephone: '',
      macAdresse: '',
    };
  }

  private resetAboForm(): Abonnement {
    return {
      activation: null,
      expiration: null,
      profilOffre: this.offresDisponibles[0] ?? 'Starter',
      commentaire: '',
      puissanceSignal: null,
    };
  }

  private toInputDateTime(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
}