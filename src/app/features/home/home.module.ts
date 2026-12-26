import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { HomeRoutingModule } from './home-routing.module';
import { HomeComponent } from './home/home.component';
import { HomeFaqComponent } from './home-faq/home-faq.component';
import { SeatDemoComponent } from './seat-demo/seat-demo.component';

@NgModule({
  declarations: [HomeComponent, HomeFaqComponent, SeatDemoComponent],
  imports: [SharedModule, HomeRoutingModule],
})
export class HomeModule {}
