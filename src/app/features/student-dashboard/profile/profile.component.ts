import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { INDIAN_CITIES, TARGET_EXAMS } from '../../../core/config/app.constants';
import { ROLE_LABEL, SLOT_META, TimeSlot } from '../../../core/models';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage, isApiError } from '../../../core/utils/api-error';
import { AppValidators } from '../../../shared/validators/app-validators';

@Component({
  selector: 'app-profile',
  standalone: false,
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent {
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly user = this.auth.user;
  protected readonly roleLabel = ROLE_LABEL;
  protected readonly cities = INDIAN_CITIES;
  protected readonly exams = TARGET_EXAMS;
  protected readonly slots = Object.entries(SLOT_META).map(([value, meta]) => ({ value: value as TimeSlot, label: meta.label }));

  protected readonly savingProfile = signal(false);
  protected readonly savingPassword = signal(false);
  protected readonly showPasswords = signal(false);

  protected readonly profileForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(2), Validators.maxLength(60)] }),
    phone: new FormControl('', { nonNullable: true, validators: [Validators.required, AppValidators.indianPhone] }),
    city: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    targetExam: new FormControl('', { nonNullable: true }),
    preferredSlot: new FormControl<TimeSlot>('full-day', { nonNullable: true }),
  });

  protected readonly passwordForm = new FormGroup(
    {
      currentPassword: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
      newPassword: new FormControl('', { nonNullable: true, validators: [Validators.required, AppValidators.strongPassword] }),
      confirmPassword: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    },
    { validators: AppValidators.matchFields('newPassword', 'confirmPassword') },
  );

  constructor() {
    this.resetProfile();
  }

  resetProfile(): void {
    const u = this.auth.user();
    if (!u) return;
    this.profileForm.reset({
      name: u.name,
      phone: u.phone,
      city: u.city,
      targetExam: u.preferences?.targetExam ?? '',
      preferredSlot: u.preferences?.preferredSlot ?? 'full-day',
    });
  }

  saveProfile(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    const v = this.profileForm.getRawValue();
    this.savingProfile.set(true);
    this.auth
      .updateProfile({
        name: v.name.trim(),
        phone: v.phone.trim(),
        city: v.city,
        preferences: { targetExam: v.targetExam || undefined, preferredSlot: v.preferredSlot },
      })
      .pipe(
        finalize(() => this.savingProfile.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.profileForm.markAsPristine();
          this.toast.success('Profile updated');
        },
        error: (err: unknown) => this.toast.error('Could not save profile', errorMessage(err)),
      });
  }

  changePassword(): void {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    const v = this.passwordForm.getRawValue();
    this.savingPassword.set(true);
    this.auth
      .changePassword(v.currentPassword, v.newPassword)
      .pipe(
        finalize(() => this.savingPassword.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.passwordForm.reset();
          this.toast.success('Password changed', 'Use your new password next time you sign in.');
        },
        error: (err: unknown) => {
          const fieldError = isApiError(err) ? err.errors['currentPassword']?.[0] : undefined;
          if (fieldError) {
            this.passwordForm.controls.currentPassword.setErrors({ server: fieldError });
          } else {
            this.toast.error('Could not change password', errorMessage(err));
          }
        },
      });
  }
}
