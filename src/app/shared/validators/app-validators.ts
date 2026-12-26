import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

const INDIAN_MOBILE = /^[6-9]\d{9}$/;
const UPI_ID = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,64}$/;

/** Luhn checksum used by all major card networks. */
export function passesLuhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return digits.length > 0 && sum % 10 === 0;
}

export class AppValidators {
  /** 10-digit Indian mobile number starting with 6–9. */
  static indianPhone(control: AbstractControl): ValidationErrors | null {
    const value = String(control.value ?? '').trim();
    return !value || INDIAN_MOBILE.test(value) ? null : { indianPhone: true };
  }

  /** At least 8 characters with an uppercase letter, a digit and a symbol. */
  static strongPassword(control: AbstractControl): ValidationErrors | null {
    const value = String(control.value ?? '');
    if (!value) {
      return null;
    }
    const strong = value.length >= 8 && /[A-Z]/.test(value) && /\d/.test(value) && /[^A-Za-z0-9]/.test(value);
    return strong ? null : { strongPassword: true };
  }

  /** Group validator: the two named controls must hold the same value. */
  static matchFields(field: string, confirmField: string): ValidatorFn {
    return (group: AbstractControl): ValidationErrors | null => {
      const a = group.get(field)?.value as unknown;
      const b = group.get(confirmField)?.value as unknown;
      return a && b && a !== b ? { fieldsMismatch: true } : null;
    };
  }

  /** UPI virtual payment address such as name@okaxis. */
  static upiId(control: AbstractControl): ValidationErrors | null {
    const value = String(control.value ?? '').trim();
    return !value || UPI_ID.test(value) ? null : { upiId: true };
  }

  /** 12–19 digit card number (spaces allowed) passing the Luhn check. */
  static cardNumber(control: AbstractControl): ValidationErrors | null {
    const digits = String(control.value ?? '').replace(/\s+/g, '');
    if (!digits) return null;
    return /^\d{12,19}$/.test(digits) && passesLuhn(digits) ? null : { cardNumber: true };
  }

  /** MM/YY expiry that is not in the past. */
  static cardExpiry(now: Date = new Date()): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      const value = String(control.value ?? '').trim();
      if (!value) return null;
      const match = /^(0[1-9]|1[0-2])\s*\/\s*(\d{2})$/.exec(value);
      if (!match) return { cardExpiry: true };
      const month = Number(match[1]);
      const year = 2000 + Number(match[2]);
      const current = now.getFullYear() * 12 + now.getMonth() + 1;
      return year * 12 + month < current ? { cardExpired: true } : null;
    };
  }

  /** 3 or 4 digit card security code. */
  static cvv(control: AbstractControl): ValidationErrors | null {
    const value = String(control.value ?? '').trim();
    return !value || /^\d{3,4}$/.test(value) ? null : { cvv: true };
  }
}
