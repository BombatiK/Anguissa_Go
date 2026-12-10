import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { UserProfile } from '../../models/user.model';
import { RegisterComponent } from '../../register/register.component';
import { MikroTikService } from '../../services/mikrotik.service';
import {
  BackendDashboardStats,
  DashboardStatsService,
} from '../../services/dashboard-stats.service';
import { FormsModule } from '@angular/forms';
import { ClientDashboardComponent } from '../client/client.component';

interface DashboardStat {
  label: string;
  value: string;
  change: string;
  isPositive: boolean;
  icon: string;
}

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RegisterComponent, ClientDashboardComponent],
  templateUrl: './admin-dashboard.component.html',
  styleUrls: ['./admin-dashboard.component.scss'],
})
export class AdminDashboardComponent implements OnInit {
  private readonly clientViewStorageKey = 'anguissa_admin_show_client_dashboard';

  private mikrotikService = inject(MikroTikService);
  private dashboardStatsService = inject(DashboardStatsService);
  private authService = inject(AuthService);
  private router = inject(Router);

  activeUsers: any[] = [];
  isLoadingUsers = false;
  isLoadingStats = false;
  errorMessage = '';
  showRegisterModal = false;

  currentUser: UserProfile | null = null;
  currentDate = new Date();
  showClientDashboard = false;

  stats: DashboardStat[] = this.buildDefaultStats();

  // Filtre et Tri
  searchTerm: string = '';
  sortColumn: string = 'user';
  sortDirection: 'asc' | 'desc' = 'asc';

  ngOnInit(): void {
    this.showClientDashboard = sessionStorage.getItem(this.clientViewStorageKey) === 'true';
    this.currentUser = this.authService.getCurrentUser();
    this.loadDashboardStats();
    this.loadMikrotikUsers();
  }

  private buildDefaultStats(): DashboardStat[] {
    return [
      { label: 'Abonnés Actifs', value: '342', change: '+12% ce mois', isPositive: true, icon: 'users' },
      { label: 'Sessions Hotspot', value: '128', change: "+5% aujourd'hui", isPositive: true, icon: 'wifi' },
      { label: 'Bande Passante (Starlink)', value: '185 Mbps', change: 'Stable', isPositive: true, icon: 'activity' },
      { label: 'Revenus du Jour', value: '85 500 FCFA', change: '+8% / hier', isPositive: true, icon: 'wallet' },
    ];
  }

  private formatNumberWithSpaces(value: number | string | undefined, fallback: string): string {
    if (value === undefined || value === null || value === '') {
      return fallback;
    }
    if (typeof value === 'number') {
      return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    }
    const parsed = Number(String(value).replace(/\s+/g, ''));
    if (!Number.isNaN(parsed) && /^-?\d+(\.\d+)?$/.test(String(value).trim())) {
      return parsed.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    }
    return String(value);
  }

  private formatBandwidth(value: number | string | undefined, fallback: string): string {
    if (value === undefined || value === null || value === '') {
      return fallback;
    }
    const str = String(value).trim();
    if (/mbps|gbps|kbps/i.test(str)) {
      return str;
    }
    return `${this.formatNumberWithSpaces(str, '185')} Mbps`;
  }

  private formatFcfa(value: number | string | undefined, fallback: string): string {
    if (value === undefined || value === null || value === '') {
      return fallback;
    }
    const str = String(value).trim();
    if (/fcfa|xaf/i.test(str)) {
      return str;
    }
    return `${this.formatNumberWithSpaces(str, '85 500')} FCFA`;
  }

  loadDashboardStats(): void {
    this.isLoadingStats = true;
    this.dashboardStatsService.getStats().subscribe({
      next: (data: BackendDashboardStats) => {
        const defaults = this.buildDefaultStats();
        this.stats = [
          {
            label: 'Abonnés Actifs',
            value: this.formatNumberWithSpaces(data?.abonnesActifs, defaults[0].value),
            change: data?.abonnesActifsEvolution ?? defaults[0].change,
            isPositive: data?.abonnesActifsPositif ?? defaults[0].isPositive,
            icon: 'users',
          },
          {
            label: 'Sessions Hotspot',
            value: this.formatNumberWithSpaces(data?.sessionsHotspot, defaults[1].value),
            change: data?.sessionsHotspotEvolution ?? defaults[1].change,
            isPositive: data?.sessionsHotspotPositif ?? defaults[1].isPositive,
            icon: 'wifi',
          },
          {
            label: 'Bande Passante (Starlink)',
            value: this.formatBandwidth(data?.bandePassanteStarlink, defaults[2].value),
            change: data?.bandePassanteEvolution ?? defaults[2].change,
            isPositive: data?.bandePassantePositif ?? defaults[2].isPositive,
            icon: 'activity',
          },
          {
            label: 'Revenus du Jour',
            value: this.formatFcfa(data?.revenusDuJour, defaults[3].value),
            change: data?.revenusDuJourEvolution ?? defaults[3].change,
            isPositive: data?.revenusDuJourPositif ?? defaults[3].isPositive,
            icon: 'wallet',
          },
        ];
        this.isLoadingStats = false;
      },
      error: (err) => {
        this.isLoadingStats = false;
        console.error('Impossible de charger les statistiques du dashboard depuis le backend :', err);
      },
    });
  }

  get currentUserRoles(): string {
    return this.currentUser?.roles.map((role) => role.name).join(', ') ?? '';
  }

  get hasMikrotikFilterOrSort(): boolean {
    return (
      this.searchTerm.trim().length > 0 ||
      this.sortColumn !== 'user' ||
      this.sortDirection !== 'asc'
    );
  }

  onLogout(): void {
    sessionStorage.removeItem(this.clientViewStorageKey);
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  navigateToDashboard(): void {
    this.showClientDashboard = false;
    sessionStorage.removeItem(this.clientViewStorageKey);

    if (this.currentUser?.roles.some((role) => role.name === 'ROLE_ADMIN' || role.name === 'ROLE_SUPER_ADMIN')) {
      this.router.navigate(['/admin/dashboard']);
    } else {
      this.router.navigate(['/staff/dashboard']);
    }
  }

  onRegister(): void {
    this.showRegisterModal = true;
  }

  // Appelé quand la popup se ferme
  onCloseRegisterModal(): void {
    this.showRegisterModal = false;
  }

  // Optionnel : rafraîchir la liste du personnel après la création
  onUserCreated(newUser: any): void {
    console.log('Nouvel utilisateur ajouté :', newUser);
    // Ex: this.loadStaffList();
  }

  onManageClients(): void {
    this.showClientDashboard = !this.showClientDashboard;
    sessionStorage.setItem(this.clientViewStorageKey, String(this.showClientDashboard));
  }

  ouvrirEtatMensuel(): void {
    this.router.navigate(['/finance/etat-mensuel'], { queryParams: { vue: 'etat-mensuel' } });
  }
  ouvrirNotifications(): void {
    this.router.navigate(['/notification']);
  }
  ouvrirProspection(): void {
    this.router.navigate(['/prospection']);
  }

  resetMikrotikFilter(): void {
    this.searchTerm = '';
    this.sortColumn = 'user';
    this.sortDirection = 'asc';
  }

  refreshAll(): void {
    this.loadDashboardStats();
    this.loadMikrotikUsers();
  }

  loadMikrotikUsers(): void {
    this.isLoadingUsers = true;
    this.mikrotikService.getActiveUsers().subscribe({
      next: (data) => {
        this.activeUsers = data;
        this.isLoadingUsers = false;
      },
      error: (err) => {
        this.errorMessage = 'Impossible de charger les utilisateurs du réseau.';
        this.isLoadingUsers = false;
        console.error(err);
      },
    });
  }

  get isSuperAdmin(): boolean {
    return this.currentUser?.roles.some((role) => role.name === 'ROLE_SUPER_ADMIN') ?? false;
  }

  ouvrirDashboardEmployes(): void {
    this.router.navigate(['/super-admin/employes']);
  }

  // Méthode appelée lors du clic sur un en-tête de colonne pour trier
  sort(column: string): void {
    if (this.sortColumn === column) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumn = column;
      this.sortDirection = 'asc';
    }
  }

  // Getter dynamique qui filtre et trie le tableau en temps réel
  get filteredAndSortedUsers(): any[] {
    if (!this.activeUsers) return [];

    // 1. Filtrage par recherche
    const filtered = this.activeUsers.filter((user) => {
      const search = this.searchTerm.toLowerCase();
      const userName = (user.user || '').toLowerCase();
      const userIp = (user.address || '').toLowerCase();
      const userMac = (user['mac-address'] || '').toLowerCase();

      return userName.includes(search) || userIp.includes(search) || userMac.includes(search);
    });

    // 2. Tri (ascendant / descendant)
    return filtered.sort((a, b) => {
      let valA = a[this.sortColumn] || '';
      let valB = b[this.sortColumn] || '';

      if (typeof valA === 'string') {
        valA = valA.toLowerCase();
        valB = valB.toLowerCase();
      }

      if (valA < valB) {
        return this.sortDirection === 'asc' ? -1 : 1;
      }
      if (valA > valB) {
        return this.sortDirection === 'asc' ? 1 : -1;
      }
      return 0;
    });
  }
}