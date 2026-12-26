import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/api-error';

@Component({
  selector: 'app-email-verification',
  standalone: false,
  templateUrl: './email-verification.component.html',
})
export class EmailVerificationComponent {
  private readonly auth = inject(AuthService);
  protected readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly verifying = signal(false);
  protected readonly verified = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly sending = signal(false);
  protected readonly demoUrl = signal<string | null>(null);

  verify(): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    const hash = this.route.snapshot.paramMap.get('hash') ?? '';
    this.verifying.set(true);
    this.error.set(null);
    this.auth.verifyEmail(id, hash).pipe(
      finalize(() => this.verifying.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => this.verified.set(true),
      error: (error: unknown) => this.error.set(errorMessage(error)),
    });
  }

  resend(): void {
    this.sending.set(true);
    this.auth.resendVerificationEmail().pipe(
      finalize(() => this.sending.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (result) => {
        this.demoUrl.set(result.demoUrl ?? null);
        this.toast.success('Verification email requested', 'Check your inbox for the latest link.');
      },
      error: (error: unknown) => this.toast.error('Could not send verification email', errorMessage(error)),
    });
  }
}
