import { Component, HostListener, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import * as L from 'leaflet';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../services/auth.service';
import { extractRoleNames, isOnlyProspectionRole } from '../../../authorization/prospection.guard';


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
}

export interface ProspectFormModel {
  nom: string;
  prenom: string;
  telephone: string;
  macAdresse: string;
  email: string;
  positionGps: string;
  statutProspection: StatutProspection;
  commentaire: string;
}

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
  private readonly apiUrl = `${environment.apiUrl}/prospects`;

  private static readonly TOAST_DURATION_MS = 4500;

  uniquementProspection = false;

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

  showMapPicker = false;
  locatingGps = false;
  pickerLatInput = '';
  pickerLngInput = '';
  private pickerMap: L.Map | null = null;
  private pickerMarker: L.CircleMarker | null = null;

  ngOnInit(): void {
    const roles = extractRoleNames(this.authService);
    this.uniquementProspection = isOnlyProspectionRole(roles);
    this.chargerProspects();
  }

  ngOnDestroy(): void {
    this.clearToast();
    this.detruireCartePicker();
  }

  retourDashboard(): void {
    if (this.uniquementProspection) {
      this.router.navigate(['/prospection']);
      return;
    }

    const roles = extractRoleNames(this.authService);
    if (roles.includes('ROLE_SUPER_ADMIN') || roles.includes('ROLE_ADMIN') || roles.includes('ADMIN')) {
      this.router.navigate(['/admin/dashboard']);
    } else {
      this.router.navigate(['/staff/dashboard']);
    }
  }

  deconnexion(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.showMapPicker) {
      this.fermerSelecteurCarte();
    } else if (this.showProspectModal) {
      this.fermerModal();
    }
  }

  private creerFormulaireVide(): ProspectFormModel {
    return {
      nom: '',
      prenom: '',
      telephone: '',
      macAdresse: '',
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
        this.prospects = Array.isArray(data) ? data : [];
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

      return (
        (p.nom ?? '').toLowerCase().includes(q) ||
        (p.prenom ?? '').toLowerCase().includes(q) ||
        (p.telephone ?? '').toLowerCase().includes(q) ||
        (p.macAdresse ?? '').toLowerCase().includes(q) ||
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
    this.editingProspectId = null;
    this.prospectForm = this.creerFormulaireVide();
    this.showProspectModal = true;
  }

  ouvrirEditionProspect(prospect: ClientProspecte): void {
    this.fermerSelecteurCarte();
    this.editingProspectId = prospect.id ?? null;
    this.prospectForm = {
      nom: prospect.nom ?? '',
      prenom: prospect.prenom ?? '',
      telephone: prospect.telephone ?? '',
      macAdresse: prospect.macAdresse ?? '',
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

    const payload = {
      nom,
      prenom,
      telephone,
      macAdresse: this.prospectForm.macAdresse.trim() || null,
      email: this.prospectForm.email.trim() || null,
      positionGps: this.prospectForm.positionGps.trim() || null,
      statutProspection: this.prospectForm.statutProspection,
      commentaire: this.prospectForm.commentaire.trim() || null,
    };

    this.saving = true;

    const requete$ = this.editingProspectId
      ? this.http.put<ClientProspecte>(`${this.apiUrl}/${this.editingProspectId}`, payload)
      : this.http.post<ClientProspecte>(this.apiUrl, payload);

    requete$.subscribe({
      next: () => {
        this.saving = false;
        const estModification = Boolean(this.editingProspectId);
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
    const raw = (this.prospectForm.positionGps ?? '').trim();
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
    this.prospectForm.positionGps = `${lat}, ${lng}`;
    this.fermerSelecteurCarte();
  }
}