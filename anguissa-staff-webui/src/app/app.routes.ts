import { Routes } from '@angular/router';
import { LoginComponent } from './login/login.component';
import { authGuard } from './authorization/auth.guard';

export const routes: Routes = [
  { path: '', redirectTo: '/login', pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  {
    path: 'admin/dashboard',
    loadComponent: () =>
      import('./dashboard/admin-dashboard/admin-dashboard.component').then(
        (m) => m.AdminDashboardComponent
      ),
    canActivate: [authGuard],
    data: { role: 'ROLE_ADMIN' },
  },
  {
    path: 'register',
    loadComponent: () =>
      import('./register/register.component').then((m) => m.RegisterComponent),
    canActivate: [authGuard],
    data: { role: 'ROLE_ADMIN' },
  },
  {
    path: 'staff/dashboard',
    loadComponent: () =>
      import('./dashboard/staff-dashboard/staff-dashboard.component').then(
        (m) => m.StaffDashboardComponent
      ),
    canActivate: [authGuard],
  },
  {
    path: 'partenariat',
    loadComponent: () =>
      import('./dashboard/finance-dashboard/finance-dashboard.component').then(
        (m) => m.FinanceDashboardComponent
      ),
    canActivate: [authGuard],
    data: { vue: 'partenaires' },
  },
  {
    path: 'finance/etat-mensuel',
    loadComponent: () =>
      import('./dashboard/finance-dashboard/finance-dashboard.component').then(
        (m) => m.FinanceDashboardComponent
      ),
    canActivate: [authGuard],
    data: { vue: 'etat-mensuel' },
  },
  { path: '**', redirectTo: 'login' },
];