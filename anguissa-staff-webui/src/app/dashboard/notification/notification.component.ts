import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ClientAbonnementService } from '../../services/client-abonnement.service';
import { Client } from '../../models/client-abonnement.model';
import { MikroTikService, WahaSendPayload } from '../../services/mikrotik.service';

export interface DestinataireNotification {
  id: number | string;
  nomComplet: string;
  telephone: string;
  macAdresse?: string;
  profilOffre?: string;
}

export interface ErreurEnvoiDestinataire {
  nomComplet: string;
  telephone: string;
  raison: string;
}

export type ModeEnvoiNotification = 'INDIVIDUEL' | 'COLLECTIF';

interface ClientsApiShape {
  content?: Client[];
  data?: Client[];
  clients?: Client[];
}

@Component({
  selector: 'app-notification',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './notification.component.html',
  styleUrl: './notification.component.scss',
})
export class NotificationComponent implements OnInit, OnDestroy {
  private readonly mikroTikService = inject(MikroTikService);
  private readonly clientService = inject(ClientAbonnementService);
  private readonly router = inject(Router);

  private readonly wahaSession = 'default';
  private static readonly SIGNATURE_EQUIPE = "#L'equipe Anguissa_Go";
  private static readonly DELAI_ENVOI_COLLECTIF_MS = 350;

  loadingClients = false;
  sending = false;
  dropdownOpen = false;

  modeEnvoi: ModeEnvoiNotification = 'INDIVIDUEL';
  destinataires: DestinataireNotification[] = [];
  searchClientQuery = '';
  selectedClient: DestinataireNotification | null = null;

  titre = '';
  message = '';

  progressionEnvoi = {
    total: 0,
    envoyes: 0,
    echecs: 0,
  };

  erreursBackend: ErreurEnvoiDestinataire[] = [];

  toastMessage = '';
  toastType: 'success' | 'error' = 'success';
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.chargerDestinatairesLegers();
  }

  ngOnDestroy(): void {
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
  }

  retourDashboard(): void {
    this.router.navigate(['/admin/dashboard']);
  }

  toggleDropdown(): void {
    this.dropdownOpen = !this.dropdownOpen;
  }

  fermerDropdown(): void {
    this.dropdownOpen = false;
  }

  changerModeEnvoi(mode: ModeEnvoiNotification): void {
    this.modeEnvoi = mode;
    if (mode === 'COLLECTIF') {
      this.dropdownOpen = false;
    }
  }

  selectionnerClient(client: DestinataireNotification): void {
    this.modeEnvoi = 'INDIVIDUEL';
    this.selectedClient = client;
    this.dropdownOpen = false;
  }

  get filteredDestinataires(): DestinataireNotification[] {
    const q = this.searchClientQuery.trim().toLowerCase();
    if (!q) {
      return this.destinataires;
    }
    return this.destinataires.filter(
      (d) =>
        d.nomComplet.toLowerCase().includes(q) ||
        d.telephone.toLowerCase().includes(q) ||
        (d.macAdresse ?? '').toLowerCase().includes(q) ||
        (d.profilOffre ?? '').toLowerCase().includes(q)
    );
  }

  get destinatairesCibles(): DestinataireNotification[] {
    if (this.modeEnvoi === 'COLLECTIF') {
      return this.destinataires;
    }
    return this.selectedClient ? [this.selectedClient] : [];
  }

  get appercuMessageFinal(): string {
    const corps = this.message.trim();
    const titrePropre = this.titre.trim();

    if (titrePropre) {
      return corps
        ? `*${titrePropre}*\n\n${corps}\n\n${NotificationComponent.SIGNATURE_EQUIPE}`
        : `*${titrePropre}*\n\n${NotificationComponent.SIGNATURE_EQUIPE}`;
    }

    return corps
      ? `${corps}\n\n${NotificationComponent.SIGNATURE_EQUIPE}`
      : `\n\n${NotificationComponent.SIGNATURE_EQUIPE}`;
  }

  chargerDestinatairesLegers(): void {
    this.loadingClients = true;

    this.clientService.getClients().subscribe({
      next: (raw: Client[] | ClientsApiShape | null | undefined) => {
        const listeBrute: Client[] = Array.isArray(raw)
          ? raw
          : Array.isArray(raw?.content)
            ? raw.content
            : Array.isArray(raw?.data)
              ? raw.data
              : Array.isArray(raw?.clients)
                ? raw.clients
                : [];

        const vus = new Set<string>();
        const compacts: DestinataireNotification[] = [];

        listeBrute.forEach((c, index) => {
          const telNormalise = this.normaliserTelephoneWhatsapp(c.telephone);
          if (!telNormalise || vus.has(telNormalise)) {
            return;
          }
          vus.add(telNormalise);

          const prenom = (c.prenom ?? '').trim();
          const nom = (c.nom ?? '').trim();
          const nomComplet =
            [prenom, nom].filter(Boolean).join(' ').trim() || `Client #${index + 1}`;
          const dernierProfil = c.abonnements?.[0]?.profilOffre ?? '';

          compacts.push({
            id: c.id ?? `${telNormalise}-${index}`,
            nomComplet,
            telephone: telNormalise,
            macAdresse: (c.macAdresse ?? '').trim(),
            profilOffre: dernierProfil.trim(),
          });
        });

        this.destinataires = compacts;
        if (this.selectedClient) {
          this.selectedClient =
            this.destinataires.find((d) => d.telephone === this.selectedClient?.telephone) ?? null;
        }
        this.loadingClients = false;
      },
      error: (err: unknown) => {
        console.error('Erreur chargement clients :', err);
        this.loadingClients = false;
        this.afficherToast(
          `Impossible de charger la liste des clients : ${this.extraireErreurBackend(err)}`,
          'error'
        );
      },
    });
  }

  private normaliserTelephoneWhatsapp(rawTel: unknown): string {
    if (rawTel === null || rawTel === undefined) {
      return '';
    }
    const digits = String(rawTel).replace(/\D+/g, '');
    if (!digits || digits === '0') {
      return '';
    }
    if (digits.length === 9 && /^[26]/.test(digits)) {
      return `237${digits}`;
    }
    return digits;
  }

  private extraireErreurBackend(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error;
      if (typeof body === 'string' && body.trim()) {
        return body.trim();
      }
      if (body && typeof body === 'object') {
        const record = body as Record<string, unknown>;
        const detail =
          (typeof record['message'] === 'string' && record['message'].trim()) ||
          (typeof record['error'] === 'string' && record['error'].trim()) ||
          (typeof record['response'] === 'string' && record['response'].trim());
        if (detail) {
          return detail;
        }
      }
      if (err.status === 0) {
        return 'Serveur inaccessible ou erreur réseau.';
      }
      return err.message || `Erreur HTTP ${err.status}`;
    }

    if (err instanceof Error && err.message.trim()) {
      return err.message.trim();
    }

    return 'Erreur inconnue retournée par le serveur.';
  }

  private async envoyerMessageWahaUnitaire(
    destinataire: DestinataireNotification
  ): Promise<void> {
    const corpsBrut = this.message.trim();
    const titreBrut = this.titre.trim();

    const payload: WahaSendPayload = {
      session: this.wahaSession,
      chatId: `${destinataire.telephone}@c.us`,
      telephone: destinataire.telephone,
      titre: titreBrut || undefined,
      text: corpsBrut,
    };

    const response = await firstValueFrom(this.mikroTikService.sendWahaNotification(payload));

    if (!response || response.success === false) {
      throw new Error(
        response?.message || response?.error || 'Échec de livraison WAHA signalé par le backend.'
      );
    }
  }

  private attendre(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async envoyerNotification(): Promise<void> {
    if (this.sending) {
      return;
    }

    const corps = this.message.trim();
    if (!corps) {
      this.afficherToast('Veuillez saisir le contenu du message.', 'error');
      return;
    }

    const cibles = this.destinatairesCibles;
    if (cibles.length === 0) {
      this.afficherToast(
        this.modeEnvoi === 'COLLECTIF'
          ? 'Aucun client avec numéro WhatsApp valide trouvé.'
          : 'Veuillez sélectionner un client dans la liste.',
        'error'
      );
      return;
    }

    if (this.modeEnvoi === 'COLLECTIF') {
      const ok = confirm(`Confirmer l'envoi collectif à ${cibles.length} client(s) via WAHA ?`);
      if (!ok) {
        return;
      }
    }

    this.sending = true;
    this.erreursBackend = [];
    this.progressionEnvoi = {
      total: cibles.length,
      envoyes: 0,
      echecs: 0,
    };

    try {
      for (let i = 0; i < cibles.length; i++) {
        const destinataire = cibles[i];
        try {
          await this.envoyerMessageWahaUnitaire(destinataire);
          this.progressionEnvoi.envoyes++;
        } catch (err: unknown) {
          this.progressionEnvoi.echecs++;
          const raison = this.extraireErreurBackend(err);
          this.erreursBackend.push({
            nomComplet: destinataire.nomComplet,
            telephone: destinataire.telephone,
            raison,
          });
          console.warn(`Échec envoi WAHA pour ${destinataire.telephone} :`, raison);
        }

        if (this.modeEnvoi === 'COLLECTIF' && i < cibles.length - 1) {
          await this.attendre(NotificationComponent.DELAI_ENVOI_COLLECTIF_MS);
        }
      }
    } finally {
      this.sending = false;
    }

    if (this.progressionEnvoi.echecs === 0) {
      this.afficherToast(
        `Message envoyé avec succès à ${this.progressionEnvoi.envoyes} destinataire(s).`,
        'success'
      );
      this.titre = '';
      this.message = '';
      this.erreursBackend = [];
    } else {
      const premiereErreur = this.erreursBackend[0]?.raison ?? 'Erreur backend';
      this.afficherToast(
        `Envoi non abouti (${this.progressionEnvoi.envoyes} réussi(s), ${this.progressionEnvoi.echecs} échec(s)) : ${premiereErreur}`,
        'error'
      );
    }
  }

  reinitialiserFormulaire(): void {
    this.titre = '';
    this.message = '';
    this.searchClientQuery = '';
    this.erreursBackend = [];
    this.progressionEnvoi = { total: 0, envoyes: 0, echecs: 0 };
  }

  private afficherToast(msg: string, type: 'success' | 'error'): void {
    this.toastMessage = msg;
    this.toastType = type;
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
    this.toastTimer = setTimeout(() => {
      this.toastMessage = '';
    }, 6500);
  }
}