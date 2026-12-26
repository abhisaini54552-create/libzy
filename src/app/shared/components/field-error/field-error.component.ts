import { Component, input } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { resolveErrorMessage } from '../../validators/validation-messages';

/** Shows the first validation message for a control once it has been touched. */
@Component({
  selector: 'app-field-error',
  standalone: false,
  templateUrl: './field-error.component.html',
  styleUrl: './field-error.component.scss',
})
export class FieldErrorComponent {
  readonly control = input.required<AbstractControl>();
  readonly label = input('This field');

  get message(): string | null {
    const control = this.control();
    if (!control.errors || !control.touched) {
      return null;
    }
    return resolveErrorMessage(control.errors, this.label());
  }
}
