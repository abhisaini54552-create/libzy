import { Directive, ElementRef, effect, inject, input } from '@angular/core';

const DURATION_MS = 900;
const NUMBER = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** Counts from zero to a value when it scrolls into view: `<strong [appCountUp]="4698" countPrefix="₹">`. */
@Directive({ selector: '[appCountUp]', standalone: false })
export class CountUpDirective {
  readonly appCountUp = input.required<number>();
  readonly countPrefix = input('');

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    effect((onCleanup) => {
      const target = this.appCountUp();
      const prefix = this.countPrefix();
      const show = (value: number): void => {
        this.el.textContent = prefix + NUMBER.format(value);
      };
      show(target);

      const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (still || typeof IntersectionObserver === 'undefined') return;

      let frame = 0;
      const observer = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        const start = performance.now();
        const step = (now: number): void => {
          const t = Math.min(1, Math.max(0, (now - start) / DURATION_MS));
          show(target * (1 - (1 - t) ** 3));
          if (t < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
      });
      observer.observe(this.el);
      onCleanup(() => {
        observer.disconnect();
        cancelAnimationFrame(frame);
      });
    });
  }
}
