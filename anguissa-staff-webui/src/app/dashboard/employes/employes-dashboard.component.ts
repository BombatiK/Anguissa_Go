import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { AppUserAdmin, UserAdminService } from '../../services/user-admin.service';
import { RegisterComponent } from '../../register/register.component';

@Component({
  selector: 'app-employes-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RegisterComponent],
  templateUrl: './employes-dashboard.component.html',
  styleUrls: ['./employes-dashboard.component.scss'],
})
export class EmployesDashboardComponent implements OnInit {
  private userAdminService = inject(UserAdminService);
  private authService = inject(AuthService);
  private router = inject(Router);

  users: AppUserAdmin[] = [];
  availableRoles: string[] = ['ROLE_SUPER_ADMIN', 'ROLE_ADMIN', 'ROLE_PROSPECTION'];
  searchQuery = '';
  roleFilter = 'TOUS';

  loading = false;
  saving = false;
  deletingId: number | null = null;
  showRegisterModal = false;

  // Édition
  editingUser: AppUserAdmin | null = null;
  editForm = {
    username: '',
    email: '',
    password: '',
    roles: [] as string[],
  };

  // Toast
  toastMessage = '';
  toastType: 'success' | 'error' = 'success';
  private toastTimer: any;

  ngOnInit(): void {
    const currentUser = this.authService.getCurrentUser();
    const isSuperAdmin = currentUser?.roles?.some((r) => r.name === 'ROLE_SUPER_ADMIN');
    if (!isSuperAdmin) {
      this.router.navigate(['/admin/dashboard']);
      return;
    }

    this.chargerRoles();
    this.chargerUtilisateurs();
  }

  chargerRoles(): void {
    this.userAdminService.getAllRoles().subscribe({
      next: (roles) => {
        if (roles && roles.length > 0) {
          this.availableRoles = Array.from(new Set(roles.map((r) => r.name)));
        }
      },
    });
  }

  chargerUtilisateurs(): void {
    this.loading = true;
    this.userAdminService.getAllUsers().subscribe({
      next: (data) => {
        this.users = data;
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.showToast(err?.error?.message || 'Erreur lors du chargement des employés.', 'error');
      },
    });
  }

  get hasActiveFilter(): boolean {
    return this.searchQuery.trim().length > 0 || this.roleFilter !== 'TOUS';
  }

  reinitialiserFiltres(): void {
    this.searchQuery = '';
    this.roleFilter = 'TOUS';
  }

  get filteredUsers(): AppUserAdmin[] {
    const q = this.searchQuery.trim().toLowerCase();
    return this.users.filter((u) => {
      const matchRole = this.roleFilter === 'TOUS' || u.roles.includes(this.roleFilter);
      const matchText =
        !q ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.roles.some((r) => r.toLowerCase().includes(q));
      return matchRole && matchText;
    });
  }

  ouvrirEdition(user: AppUserAdmin): void {
    this.editingUser = user;
    this.editForm = {
      username: user.username,
      email: user.email,
      password: '',
      roles: [...user.roles],
    };
  }

  fermerEdition(): void {
    this.editingUser = null;
  }

  toggleRoleEdit(role: string): void {
    const idx = this.editForm.roles.indexOf(role);
    if (idx >= 0) {
      if (this.editForm.roles.length > 1) {
        this.editForm.roles.splice(idx, 1);
      }
    } else {
      this.editForm.roles.push(role);
    }
  }

  enregistrerModification(): void {
    if (!this.editingUser) return;
    if (!this.editForm.username.trim() || !this.editForm.email.trim()) {
      this.showToast("Nom d'utilisateur et email obligatoires.", 'error');
      return;
    }

    this.saving = true;
    this.userAdminService
      .updateUser(this.editingUser.id, {
        username: this.editForm.username.trim(),
        email: this.editForm.email.trim(),
        password: this.editForm.password.trim() || undefined,
        roles: this.editForm.roles,
      })
      .subscribe({
        next: (updated) => {
          this.saving = false;
          this.users = this.users.map((u) => (u.id === updated.id ? updated : u));
          this.fermerEdition();
          this.showToast('Employé mis à jour avec succès.', 'success');
        },
        error: (err) => {
          this.saving = false;
          this.showToast(err?.error?.message || 'Erreur lors de la modification.', 'error');
        },
      });
  }

  supprimerUtilisateur(user: AppUserAdmin): void {
    if (!confirm(`Supprimer définitivement le compte « ${user.username} » ?`)) {
      return;
    }
    this.deletingId = user.id;
    this.userAdminService.deleteUser(user.id).subscribe({
      next: () => {
        this.deletingId = null;
        this.users = this.users.filter((u) => u.id !== user.id);
        this.showToast(`Compte « ${user.username} » supprimé.`, 'success');
      },
      error: (err) => {
        this.deletingId = null;
        this.showToast(err?.error?.message || 'Impossible de supprimer ce compte.', 'error');
      },
    });
  }

  formatRole(role: string): string {
    return role.replace(/^ROLE_/, '');
  }

  retourDashboard(): void {
    this.router.navigate(['/admin/dashboard']);
  }

  onUserCreated(): void {
    this.chargerUtilisateurs();
    this.showToast('Nouvel employé créé.', 'success');
  }

  private showToast(msg: string, type: 'success' | 'error'): void {
    this.toastMessage = msg;
    this.toastType = type;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => (this.toastMessage = ''), 4000);
  }
}