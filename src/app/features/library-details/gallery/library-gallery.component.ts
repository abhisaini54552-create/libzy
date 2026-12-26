import { Component, computed, input, linkedSignal } from '@angular/core';

@Component({
  selector: 'app-library-gallery',
  standalone: false,
  templateUrl: './library-gallery.component.html',
  styleUrl: './library-gallery.component.scss',
})
export class LibraryGalleryComponent {
  readonly images = input.required<string[]>();
  readonly name = input('');

  /** Resets to the first photo whenever the image set changes. */
  protected readonly index = linkedSignal({ source: this.images, computation: () => 0 });
  protected readonly current = computed(() => this.images()[this.index()] ?? '');

  show(i: number): void {
    const count = this.images().length;
    if (count) this.index.set((i + count) % count);
  }
}
