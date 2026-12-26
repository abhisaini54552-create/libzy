import { Component, effect, inject, input, output } from '@angular/core';
import { NonNullableFormBuilder } from '@angular/forms';

export interface LibrarySearchTerms {
  q: string;
  city: string;
}

/** Search input with optional city picker and "near me" action. */
@Component({
  selector: 'app-library-search-bar',
  standalone: false,
  templateUrl: './library-search-bar.component.html',
  styleUrl: './library-search-bar.component.scss',
})
export class LibrarySearchBarComponent {
  readonly query = input('');
  readonly city = input('');
  readonly cities = input<readonly string[]>([]);
  readonly locating = input(false);
  readonly size = input<'md' | 'lg'>('md');

  readonly search = output<LibrarySearchTerms>();
  readonly locate = output<void>();

  protected readonly form = inject(NonNullableFormBuilder).group({ q: [''], city: [''] });

  constructor() {
    effect(() => this.form.setValue({ q: this.query(), city: this.city() }, { emitEvent: false }));
  }

  submit(): void {
    const { q, city } = this.form.getRawValue();
    this.search.emit({ q: q.trim(), city });
  }
}
