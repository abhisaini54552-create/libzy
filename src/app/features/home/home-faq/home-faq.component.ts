import { Component } from '@angular/core';
import { FAQS } from '../home.content';

@Component({
  selector: 'app-home-faq',
  standalone: false,
  templateUrl: './home-faq.component.html',
  styleUrl: './home-faq.component.scss',
})
export class HomeFaqComponent {
  protected readonly faqs = FAQS;
}
