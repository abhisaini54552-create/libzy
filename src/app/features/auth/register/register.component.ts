import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';
import { INDIAN_CITIES } from '../../../core/config/app.constants';
import { SelfRegisterRole } from '../../../core/models';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage, isApiError } from '../../../core/utils/api-error';
import { AppValidators } from '../../../shared/validators/app-validators';

interface RoleOption {
  value: SelfRegisterRole;
  icon: string;
  title: string;
  text: string;
}

@Component({
  selector: 'app-register',
  standalone: false,
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
})
export class RegisterComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly cities = INDIAN_CITIES;
  protected readonly roleOptions: readonly RoleOption[] = [
    { value: 'student', icon: 'school', title: 'I am a student', text: 'Find and book study spaces' },
    { value: 'owner', icon: 'storefront', title: 'I own a library', text: 'List and manage my library' },
  ];
  protected readonly submitting = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly formError = signal<string | null>(null);

  protected readonly form = this.fb.group(
    {
      role: [this.initialRole(), Validators.required],
      name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(60)]],
      email: ['', [Validators.required, Validators.email]],
      phone: ['', [Validators.required, AppValidators.indianPhone]],
      city: ['Indore', Validators.required],
      password: ['', [Validators.required, AppValidators.strongPassword]],
      confirmPassword: ['', Validators.required],
      acceptTerms: [false, Validators.requiredTrue],
    },
    { validators: AppValidators.matchFields('password', 'confirmPassword') },
  );

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { role, name, email, phone, city, password } = this.form.getRawValue();
    this.submitting.set(true);
    this.formError.set(null);

    this.auth
      .register({ role, name, email, phone, city, password })
      .pipe(
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (user) => {
          this.toast.success('Account created', `Welcome to Libzy, ${user.name.split(' ')[0]}!`);
          void this.router.navigateByUrl(this.auth.homeRoute(user.role));
        },
        error: (err: unknown) => this.handleError(err),
      });
  }

  private handleError(err: unknown): void {
    if (isApiError(err)) {
      for (const [field, messages] of Object.entries(err.errors)) {
        const control = this.form.get(field);
        if (control && messages.length) {
          control.setErrors({ server: messages[0] });
          control.markAsTouched();
        }
      }
    }
    this.formError.set(errorMessage(err, 'Unable to create your account. Please try again.'));
  }

  private initialRole(): SelfRegisterRole {
    return inject(ActivatedRoute).snapshot.queryParamMap.get('role') === 'owner' ? 'owner' : 'student';
  }
}
