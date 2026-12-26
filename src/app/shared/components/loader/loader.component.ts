import { Component, input } from '@angular/core';

export type LoaderVariant = 'spinner' | 'page' | 'bar';

@Component({
  selector: 'app-loader',
  standalone: false,
  templateUrl: './loader.component.html',
  styleUrl: './loader.component.scss',
})
export class LoaderComponent {
  readonly variant = input<LoaderVariant>('spinner');
  readonly label = input('Loading…');
}
