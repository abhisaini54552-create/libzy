import { Directive, ElementRef, inject, input } from '@angular/core';

const DEFAULT_FALLBACK = 'assets/images/library-placeholder.svg';

/** Swaps a broken image for a local placeholder: `<img [src]="url" appImgFallback>` */
@Directive({
  selector: 'img[appImgFallback]',
  standalone: false,
  host: { '(error)': 'onError()' },
})
export class ImgFallbackDirective {
  readonly appImgFallback = input<string>('');
  private readonly img = inject<ElementRef<HTMLImageElement>>(ElementRef);

  onError(): void {
    const fallback = this.appImgFallback() || DEFAULT_FALLBACK;
    if (!this.img.nativeElement.src.endsWith(fallback)) {
      this.img.nativeElement.src = fallback;
    }
  }
}
