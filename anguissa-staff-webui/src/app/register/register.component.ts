import { Component, EventEmitter, OnInit, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../services/auth.service';
import { environment } from '../../environments/environment';

export interface RoleOption {
  id?: number | string;
  name: string;
  label?: string;
}

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './register.component.html',
  styleUrls: ['./register.component.scss']
})
export class RegisterComponent implements OnInit {
  @Output() closeModal = new EventEmitter<void>();
  @Output() userCreated = new EventEmitter<any>();

  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private http = inject(HttpClient);

  roles: RoleOption[] = [
    { name: 'staff', label: 'Staff / Agent' },
    { name: 'admin', label: 'Administrateur' }
  ];

  registerForm: FormGroup = this.fb.group({
    username: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(4)]],
    role: ['staff', [Validators.required]]
  });

  isLoading = false;
  isLoadingRoles = false;
  errorMessage = '';
  successMessage = '';
  currentYear = new Date().getFullYear();

  ngOnInit(): void {
    this.loadRolesFromBackend();
  }

  private loadRolesFromBackend(): void {
    this.isLoadingRoles = true;
    this.http.get<any[]>(`${environment.apiUrl}/roles`).subscribe({
      next: (data) => {
        this.isLoadingRoles = false;
        if (Array.isArray(data) && data.length > 0) {
          this.roles = data.map((item) => {
            const rawName = typeof item === 'string' ? item : (item?.name ?? '');
            return {
              id: typeof item === 'object' ? item?.id : undefined,
              name: rawName,
              label: item?.label ?? this.formatRoleLabel(rawName)
            };
          }).filter((r) => Boolean(r.name));

          const currentRole = this.registerForm.get('role')?.value;
          if (!this.roles.some((r) => r.name === currentRole)) {
            this.registerForm.patchValue({ role: this.roles[0].name });
          }
        }
      },
      error: (err) => {
        this.isLoadingRoles = false;
        console.warn('Impossible de charger les rôles depuis le backend, liste par défaut conservée :', err);
      }
    });
  }

  private formatRoleLabel(roleName: string): string {
    const clean = roleName.replace(/^ROLE_/i, '').toLowerCase();
    if (clean === 'admin') return 'Administrateur';
    if (clean === 'staff') return 'Staff / Agent';
    if (clean === 'prospection') return 'Prospection';
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }

  onSubmit(): void {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.authService.register(this.registerForm.value).subscribe({
      next: (res) => {
        this.isLoading = false;
        this.successMessage = 'Compte créé avec succès !';

        setTimeout(() => {
          this.userCreated.emit(res);
          this.closeModal.emit();
        }, 1200);
      },
      error: (err) => {
        this.isLoading = false;
        this.errorMessage = err?.error?.message || 'Erreur lors de la création du compte.';
      }
    });
  }

  onClose(): void {
    this.closeModal.emit();
  }
}