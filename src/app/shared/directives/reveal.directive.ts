import { Directive, ElementRef, OnDestroy, OnInit, inject, input } from '@angular/core';

/**
 * Fades an element up the first time it scrolls into view: `<section appReveal [revealDelay]="80">`.
 * Content is only hidden when the browser can reveal it again. Styles live in `_motion.scss`.
 */
@Directive({ selector: '[appReveal]', standalone: false })
export class RevealDirective implements OnInit, OnDestroy {
  /** Milliseconds to wait once visible; use it to stagger neighbours. */
  readonly revealDelay = input(0);

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private observer?: IntersectionObserver;

  ngOnInit(): void {
    if (typeof IntersectionObserver === 'undefined') return;
    this.el.classList.add('reveal');
    this.el.style.setProperty('--reveal-delay', `${this.revealDelay()}ms`);
    this.observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        this.el.classList.add('is-visible');
        this.observer?.disconnect();
      },
      { rootMargin: '0px 0px -40px 0px' },
    );
    this.observer.observe(this.el);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }
}
