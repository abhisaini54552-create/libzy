import { FormControl, FormGroup } from '@angular/forms';
import { AppValidators } from './app-validators';

describe('AppValidators', () => {
  it('validates Indian mobile numbers', () => {
    expect(AppValidators.indianPhone(new FormControl('9826012345'))).toBeNull();
    expect(AppValidators.indianPhone(new FormControl('1234567890'))).toEqual({ indianPhone: true });
    expect(AppValidators.indianPhone(new FormControl(''))).toBeNull();
  });

  it('requires strong passwords', () => {
    expect(AppValidators.strongPassword(new FormControl('Student@123'))).toBeNull();
    expect(AppValidators.strongPassword(new FormControl('password'))).toEqual({ strongPassword: true });
  });

  it('flags mismatched fields', () => {
    const group = new FormGroup(
      { a: new FormControl('Abc@1234'), b: new FormControl('Abc@12345') },
      { validators: AppValidators.matchFields('a', 'b') },
    );
    expect(group.hasError('fieldsMismatch')).toBe(true);
    group.controls.b.setValue('Abc@1234');
    expect(group.hasError('fieldsMismatch')).toBe(false);
  });
});

describe('AppValidators (payments)', () => {
  it('validates UPI IDs', () => {
    expect(AppValidators.upiId(new FormControl('aarav@okaxis'))).toBeNull();
    expect(AppValidators.upiId(new FormControl('aarav'))).toEqual({ upiId: true });
  });

  it('checks card numbers with Luhn', () => {
    expect(AppValidators.cardNumber(new FormControl('4111 1111 1111 1111'))).toBeNull();
    expect(AppValidators.cardNumber(new FormControl('4000 0000 0000 0002'))).toBeNull();
    expect(AppValidators.cardNumber(new FormControl('4111 1111 1111 1112'))).toEqual({ cardNumber: true });
  });

  it('rejects past or malformed expiry dates', () => {
    const validator = AppValidators.cardExpiry(new Date(2026, 11, 22));
    expect(validator(new FormControl('12/26'))).toBeNull();
    expect(validator(new FormControl('11/26'))).toEqual({ cardExpired: true });
    expect(validator(new FormControl('13/27'))).toEqual({ cardExpiry: true });
  });

  it('validates CVV length', () => {
    expect(AppValidators.cvv(new FormControl('123'))).toBeNull();
    expect(AppValidators.cvv(new FormControl('12'))).toEqual({ cvv: true });
  });
});
