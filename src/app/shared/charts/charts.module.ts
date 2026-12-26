import { NgModule } from '@angular/core';
import { ChartComponent } from './chart.component';

/** Chart.js wrapper. Kept out of SharedModule so Chart.js only loads with features that draw charts. */
@NgModule({
  declarations: [ChartComponent],
  exports: [ChartComponent],
})
export class ChartsModule {}
