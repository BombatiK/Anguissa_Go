import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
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
export class ClientDashboardComponent implements OnInit {
  private readonly api = inject(ClientAbonnementService);
  private readonly dureeCycleJours = 30;
  private readonly msParJour = 1000 * 60 * 60 * 24;

  clients: Client[] = [];
  filteredClients: Client[] = [];
  searchQuery = '';
  filtreStatut: 'TOUS' | 'ACTIFS' | 'EXPIRES' = 'TOUS';
  loading = false;
  errorMessage = '';

  expandedClientId: number | null = null;
  loadingHistoriqueClientId: number | null = null;
  disablingClientId: number | null = null;

  showClientModal = false;
  editingClientId: number | null = null;
  clientForm: Client = this.resetClientForm();

  showAboModal = false;
  selectedClientForAbo: Client | null = null;
  editingAboId: number | null = null;
  aboForm: Abonnement = this.resetAboForm();
  renewingAboId: number | null = null;

  isClientSuspendu(client: Client): boolean {
    return Boolean(client.desactive);
  }

  ngOnInit(): void {
    this.chargerDonnees();
  }

  chargerDonnees(): void {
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
              },
            });
          }
        });

        this.appliquerFiltres();
        this.loading = false;
      },
      error: (err) => {
        this.errorMessage = 'Impossible de charger la liste des clients.';
        console.error(err);
        this.loading = false;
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
    this.chargerHistoriqueClient(client, true);
  }

  chargerHistoriqueClient(client: Client, showSpinner = false): void {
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
      },
      error: (err) => {
        console.error('Erreur chargement historique abonnements', err);
        this.loadingHistoriqueClientId = null;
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

    this.filteredClients = this.clients.filter((c) => {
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
      },
      error: (err) => {
        console.error('Erreur changement suspension MikroTik', err);
        this.errorMessage = estSuspendu
          ? 'Échec de la réactivation côté MikroTik.'
          : 'Échec de la suspension côté MikroTik.';
        this.disablingClientId = null;
      },
    });
  }

  ouvrirNouveauClient(): void {
    this.editingClientId = null;
    this.clientForm = this.resetClientForm();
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
    const payload: Client = {
      ...this.clientForm,
      macAdresse: this.clientForm.macAdresse?.trim()
        ? this.clientForm.macAdresse.trim().toUpperCase()
        : null,
    };

    if (this.editingClientId) {
      this.api.updateClient(this.editingClientId, payload).subscribe({
        next: () => {
          this.showClientModal = false;
          this.chargerDonnees();
        },
        error: (err) => console.error('Erreur mise à jour client', err),
      });
    } else {
      this.api.createClient(payload).subscribe({
        next: () => {
          this.showClientModal = false;
          this.chargerDonnees();
        },
        error: (err) => console.error('Erreur création client', err),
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
        this.chargerDonnees();
      },
      error: (err) => console.error('Erreur suppression client', err),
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
    const dernierOffre = this.getDernierAbonnement(client)?.profilOffre ?? 'Starter';
    this.aboForm = {
      activation: nowIso,
      expiration: plus30Jours,
      profilOffre: dernierOffre,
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
    this.aboForm = {
      id: abo.id,
      activation: abo.activation ? this.toInputDateTime(new Date(this.parseDateMs(abo.activation))) : null,
      expiration: abo.expiration ? this.toInputDateTime(new Date(this.parseDateMs(abo.expiration))) : null,
      profilOffre: abo.profilOffre ?? '',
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
      profilOffre: this.aboForm.profilOffre?.trim() || null,
      commentaire: this.aboForm.commentaire?.trim() || null,
      puissanceSignal: this.aboForm.puissanceSignal,
    };

    if (this.editingAboId) {
      this.api.updateAbonnement(this.editingAboId, payload).subscribe({
        next: () => {
          this.showAboModal = false;
          this.chargerDonnees();
        },
        error: (err) => console.error('Erreur mise à jour abonnement', err),
      });
    } else {
      this.api.createAbonnement(this.selectedClientForAbo.id, payload).subscribe({
        next: () => {
          this.showAboModal = false;
          this.chargerDonnees();
        },
        error: (err) => console.error('Erreur création abonnement', err),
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
      this.chargerDonnees();
      if (this.expandedClientId === client.id) {
        this.chargerHistoriqueClient(client, false);
      }
    },
    error: (err) => {
      console.error('Erreur renouvellement +30 jours :', err);
      this.errorMessage = 'Échec du renouvellement +30 jours / mise à jour MikroTik ou WAHA.';
      this.renewingAboId = null;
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
      next: () => this.chargerDonnees(),
      error: (err) => console.error('Erreur suppression abonnement', err),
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
      profilOffre: 'Starter',
      commentaire: '',
      puissanceSignal: null,
    };
  }

  private toInputDateTime(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
}