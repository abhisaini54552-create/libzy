import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { errorMessage } from '../../../core/utils/api-error';
import { AppValidators } from '../../../shared/validators/app-validators';

@Component({
  selector: 'app-password-reset',
  standalone: false,
  templateUrl: './password-reset.component.html',
  styleUrl: './password-reset.component.scss',
})
export class PasswordResetComponent {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly mode = this.route.snapshot.data['mode'] as 'request' | 'reset';
  protected readonly submitting = signal(false);
  protected readonly submitted = signal(false);
  protected readonly demoResetUrl = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    email: new FormControl(this.route.snapshot.queryParamMap.get('email') ?? '', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    token: new FormControl(this.route.snapshot.queryParamMap.get('token') ?? '', { nonNullable: true, validators: [Validators.required] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required, AppValidators.strongPassword] }),
    confirmation: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  }, { validators: AppValidators.matchFields('password', 'confirmation') });

  submit(): void {
    this.error.set(null);
    if (this.mode === 'request') {
      this.form.controls.email.markAsTouched();
      if (this.form.controls.email.invalid) return;
      this.submitting.set(true);
      this.auth.requestPasswordReset(this.form.controls.email.value).pipe(
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      ).subscribe({
        next: ({ demoToken }) => {
          this.submitted.set(true);
          if (demoToken) this.demoResetUrl.set(`/auth/reset-password?email=${encodeURIComponent(this.form.controls.email.value)}&token=${encodeURIComponent(demoToken)}`);
        },
        error: (error: unknown) => this.error.set(errorMessage(error)),
      });
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { email, token, password } = this.form.getRawValue();
    this.submitting.set(true);
    this.auth.resetPassword(email, token, password).pipe(
      finalize(() => this.submitting.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        this.submitted.set(true);
        this.form.reset({ email, token, password: '', confirmation: '' });
      },
      error: (error: unknown) => this.error.set(errorMessage(error)),
    });
  }

  signIn(): void {
    void this.router.navigate(['/auth/login']);
  }
}
