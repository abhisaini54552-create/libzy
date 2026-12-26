import { ValidationErrors } from '@angular/forms';

interface LengthError {
  requiredLength: number;
}

/** Maps Angular / custom validation errors to a single user-facing message. */
export function resolveErrorMessage(errors: ValidationErrors, label: string): string {
  if (errors['required']) return `${label} is required.`;
  if (errors['email']) return 'Enter a valid email address.';
  if (errors['minlength']) return `${label} must be at least ${(errors['minlength'] as LengthError).requiredLength} characters.`;
  if (errors['maxlength']) return `${label} must be at most ${(errors['maxlength'] as LengthError).requiredLength} characters.`;
  if (errors['min']) return `${label} is too low.`;
  if (errors['max']) return `${label} is too high.`;
  if (errors['indianPhone']) return 'Enter a valid 10-digit Indian mobile number.';
  if (errors['strongPassword']) return 'Use 8+ characters with an uppercase letter, a number and a symbol.';
  if (errors['upiId']) return 'Enter a valid UPI ID, e.g. name@okaxis.';
  if (errors['cardNumber']) return 'Enter a valid card number.';
  if (errors['cardExpiry']) return 'Enter the expiry as MM/YY.';
  if (errors['cardExpired']) return 'This card has expired.';
  if (errors['cvv']) return 'Enter the 3 or 4 digit CVV.';
  if (typeof errors['server'] === 'string') return errors['server'];
  if (errors['pattern']) return `Enter a valid ${label.toLowerCase()}.`;
  return `${label} is invalid.`;
}
