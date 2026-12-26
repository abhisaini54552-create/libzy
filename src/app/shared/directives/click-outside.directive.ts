import { Directive, ElementRef, inject, output } from '@angular/core';

/** Emits when the user clicks outside the host element or presses Escape. */
@Directive({
  selector: '[appClickOutside]',
  standalone: false,
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'appClickOutside.emit()',
  },
})
export class ClickOutsideDirective {
  readonly appClickOutside = output<void>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  onDocumentClick(event: MouseEvent): void {
    const target = event.target;
    if (target instanceof Node && !this.host.nativeElement.contains(target)) {
      this.appClickOutside.emit();
    }
  }
}
