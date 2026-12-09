import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService, SessionAlert } from '../services/auth.service';
import { Observable } from 'rxjs';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss']
})
export class LoginComponent implements OnInit {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  sessionAlert$: Observable<SessionAlert | null> = this.authService.sessionAlert$;

  loginForm: FormGroup = this.fb.group({
    username: ['', [Validators.required]],
    password: ['', [Validators.required, Validators.minLength(4)]]
  });

  isLoading = false;
  errorMessage: string | null = null;
  currentYear = new Date().getFullYear();

  ngOnInit(): void {
    const reason = this.route.snapshot.queryParamMap.get('reason');
    if (reason === 'jwt-expired' && !this.authService) {
      this.errorMessage = 'Votre session a expiré (JWT expiré). Veuillez vous reconnecter.';
    } else if (reason === 'backend-down' && !this.authService) {
      this.errorMessage = 'Connexion au serveur backend interrompue. Vous avez été déconnecté.';
    }
  }

  dismissSessionAlert(): void {
    this.authService.clearSessionAlert();
  }

  onSubmit(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isLoading = true;
    this.errorMessage = null;
    this.authService.clearSessionAlert();

    const { username, password } = this.loginForm.value;

    this.authService.login(username, password).subscribe({
      next: (userProfile) => {
        this.isLoading = false;
        console.log('Profil reçu du backend :', userProfile);
        console.log('Rôles reçus :', userProfile.roles);

        const hasProspectionRole = userProfile.roles?.some(
          (role) => role.name === 'ROLE_PROSPECTION'
        );
        const hasAdminRole = userProfile.roles?.some(
          (role) => role.name === 'ROLE_ADMIN' || role.name === 'ROLE_SUPER_ADMIN'
        );

        if (hasProspectionRole) {
          this.router.navigate(['/prospection']);
        } else if (hasAdminRole) {
          this.router.navigate(['/admin/dashboard']);
        } else {
          this.router.navigate(['/staff/dashboard']);
        }
      },
      error: (err) => {
        this.isLoading = false;
        if (err?.status === 0 || err?.status === 502 || err?.status === 503 || err?.status === 504 || err?.name === 'TimeoutError') {
          this.errorMessage = 'Connexion au serveur backend impossible ou interrompue.';
        } else {
          this.errorMessage = err?.error?.message || 'Identifiants incorrects ou serveur indisponible.';
        }
      }
    });
  }
}