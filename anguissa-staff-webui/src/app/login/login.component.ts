import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss']
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);

  loginForm: FormGroup = this.fb.group({
    username: ['', [Validators.required]],
    password: ['', [Validators.required, Validators.minLength(4)]]
  });

  isLoading = false;
  errorMessage: string | null = null;
  currentYear = new Date().getFullYear();

  onSubmit(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isLoading = true;
    this.errorMessage = null;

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
        this.errorMessage = err?.error?.message || 'Identifiants incorrects ou serveur indisponible.';
      }
    });
  }
}