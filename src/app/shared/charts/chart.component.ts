import { Component, ElementRef, afterRenderEffect, input, viewChild } from '@angular/core';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  ChartConfiguration,
  DoughnutController,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';

// Register only what the app uses (keeps the bundle small).
Chart.register(
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  DoughnutController,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
);
Chart.defaults.font.family = "'Inter', system-ui, sans-serif";
Chart.defaults.color = '#64748b';
Chart.defaults.maintainAspectRatio = false;

/** Responsive Chart.js canvas. Recreates the chart whenever `config` changes. */
@Component({
  selector: 'app-chart',
  standalone: false,
  templateUrl: './chart.component.html',
  styleUrl: './chart.component.scss',
})
export class ChartComponent {
  readonly config = input.required<ChartConfiguration>();
  readonly height = input('260px');
  /** Text alternative describing what the chart shows. */
  readonly label = input.required<string>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    afterRenderEffect((onCleanup) => {
      const config = this.config();
      let chart: Chart | undefined;
      try {
        chart = new Chart(this.canvas().nativeElement, config);
      } catch {
        // Canvas unavailable (e.g. server or test environment): leave the text alternative.
      }
      onCleanup(() => chart?.destroy());
    });
  }
}
