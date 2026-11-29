import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { UserProfile } from '../../models/user.model';
import { RegisterComponent } from '../../register/register.component';
import { MikroTikService } from '../../services/mikrotik.service';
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
  styleUrls: ['./admin-dashboard.component.scss']
})
export class AdminDashboardComponent implements OnInit {
  private readonly clientViewStorageKey = 'anguissa_admin_show_client_dashboard';

  private mikrotikService = inject(MikroTikService);
  private authService = inject(AuthService);
  private router = inject(Router);

  activeUsers: any[] = [];
  isLoadingUsers = false;
  errorMessage = '';
  showRegisterModal = false;

  currentUser: UserProfile | null = null;
  currentDate = new Date();
  showClientDashboard = false;

  // Données de démonstration pour les statistiques
  stats: DashboardStat[] = [
    { label: 'Abonnés Actifs', value: '342', change: '+12% ce mois', isPositive: true, icon: 'users' },
    { label: 'Sessions Hotspot', value: '128', change: '+5% aujourd\'hui', isPositive: true, icon: 'wifi' },
    { label: 'Bande Passante (Starlink)', value: '185 Mbps', change: 'Stable', isPositive: true, icon: 'activity' },
    { label: 'Revenus du Jour', value: '85 500 FCFA', change: '+8% / hier', isPositive: true, icon: 'wallet' }
  ];

  // Liste des requêtes/activités récentes
  recentActivities = [
    { id: 'ACT-001', user: 'Paul Nguema', type: 'Recharge Coupon 24h', amount: '1 000 FCFA', status: 'Succès', time: 'Il y a 5 min' },
    { id: 'ACT-002', user: 'Marcelle Tchakounte', type: 'Abonnement Mensuel 10M', amount: '15 000 FCFA', status: 'Succès', time: 'Il y a 18 min' },
    { id: 'ACT-003', user: 'Client_Hotspot_89', type: 'Session Expirée', amount: '-', status: 'Terminé', time: 'Il y a 42 min' },
    { id: 'ACT-004', user: 'Jean-Baptiste', type: 'Ticket Support MikroTik', amount: '-', status: 'En cours', time: 'Il y a 1h' }
  ];

  // Filtre et Tri
  searchTerm: string = '';
  sortColumn: string = 'user';
  sortDirection: 'asc' | 'desc' = 'asc';

  ngOnInit(): void {
    this.showClientDashboard = sessionStorage.getItem(this.clientViewStorageKey) === 'true';
    this.currentUser = this.authService.getCurrentUser();
    this.loadMikrotikUsers();
  }

  get currentUserRoles(): string {
    return this.currentUser?.roles.map((role) => role.name).join(', ') ?? '';
  }

  onLogout(): void {
    sessionStorage.removeItem(this.clientViewStorageKey);
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  navigateToDashboard(): void {
    this.showClientDashboard = false;
    sessionStorage.removeItem(this.clientViewStorageKey);

    if (this.currentUser?.roles.some((role) => role.name === 'ROLE_ADMIN')) {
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
      }
    });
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
    const filtered = this.activeUsers.filter(user => {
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