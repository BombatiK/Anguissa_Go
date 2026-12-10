import { Routes } from '@angular/router';
import { LoginComponent } from './login/login.component';
import { authGuard } from './authorization/auth.guard';
import { prospectionOnlyGuard } from './authorization/prospection.guard';
import { superAdminGuard } from './authorization/super-admin.guard';

export const routes: Routes = [
  { path: '', redirectTo: '/login', pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  {
    path: 'prospection',
    loadComponent: () =>
      import('./dashboard/prospection/prospect/prospect.component').then(
        (m) => m.ClientProspectionComponent
      ),
    canActivate: [authGuard],
    data: { roles: ['ROLE_ADMIN', 'ROLE_SUPER_ADMIN', 'ROLE_PROSPECTION'] },
  },
  {
    path: 'admin/dashboard',
    loadComponent: () =>
      import('./dashboard/admin-dashboard/admin-dashboard.component').then(
        (m) => m.AdminDashboardComponent
      ),
    canActivate: [authGuard, prospectionOnlyGuard],
    data: { roles: ['ROLE_ADMIN', 'ROLE_SUPER_ADMIN'] },
  },
  {
    path: 'clients',
    loadComponent: () =>
      import('./dashboard/client/client.component').then(
        (m) => m.ClientDashboardComponent
      ),
    canActivate: [authGuard, prospectionOnlyGuard],
    data: { roles: ['ROLE_ADMIN', 'ROLE_SUPER_ADMIN'] },
  },
  {
    path: 'register',
    loadComponent: () =>
      import('./register/register.component').then((m) => m.RegisterComponent),
    canActivate: [authGuard, prospectionOnlyGuard],
    data: { roles: ['ROLE_ADMIN', 'ROLE_SUPER_ADMIN'] },
  },
  {
    path: 'notification',
    loadComponent: () =>
      import('./dashboard/notification/notification.component').then((m) => m.NotificationComponent),
    canActivate: [authGuard, prospectionOnlyGuard],
    data: { roles: ['ROLE_ADMIN', 'ROLE_SUPER_ADMIN'] },
  },
  {
    path: 'staff/dashboard',
    loadComponent: () =>
      import('./dashboard/staff-dashboard/staff-dashboard.component').then(
        (m) => m.StaffDashboardComponent
      ),
    canActivate: [authGuard, prospectionOnlyGuard],
  },
  {
    path: 'partenariat',
    loadComponent: () =>
      import('./dashboard/finance-dashboard/finance-dashboard.component').then(
        (m) => m.FinanceDashboardComponent
      ),
    canActivate: [authGuard, prospectionOnlyGuard],
    data: { vue: 'partenaires' },
  },
  {
    path: 'super-admin/employes',
    loadComponent: () =>
      import('./dashboard/employes/employes-dashboard.component').then(
        (m) => m.EmployesDashboardComponent
      ),
    canActivate: [superAdminGuard],
  },
  {
    path: 'finance/etat-mensuel',
    loadComponent: () =>
      import('./dashboard/finance-dashboard/finance-dashboard.component').then(
        (m) => m.FinanceDashboardComponent
      ),
    canActivate: [authGuard, prospectionOnlyGuard],
    data: { vue: 'etat-mensuel' },
  },
  { path: '**', redirectTo: 'login' },
];