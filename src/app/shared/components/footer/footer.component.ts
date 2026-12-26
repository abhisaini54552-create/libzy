import { Component } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { SUPPORT_CONTACT } from '../../../core/config/app.constants';
import { NavItem } from '../../../core/models';

interface FooterColumn {
  title: string;
  links: NavItem[];
}

@Component({
  selector: 'app-footer',
  standalone: false,
  templateUrl: './footer.component.html',
  styleUrl: './footer.component.scss',
})
export class FooterComponent {
  protected readonly appName = environment.appName;
  protected readonly year = new Date().getFullYear();
  protected readonly contact = SUPPORT_CONTACT;
  protected readonly columns: readonly FooterColumn[] = [
    {
      title: 'Platform',
      links: [
        { label: 'Find libraries', icon: 'travel_explore', route: '/libraries' },
        { label: 'How it works', icon: 'route', route: '/', fragment: 'how-it-works' },
        { label: 'Features', icon: 'auto_awesome', route: '/', fragment: 'features' },
        { label: 'Sign in', icon: 'login', route: '/auth/login' },
      ],
    },
    {
      title: 'Legal',
      links: [
        { label: 'Terms of Service', icon: 'description', route: '/terms' },
        { label: 'Privacy Policy', icon: 'privacy_tip', route: '/privacy' },
      ],
    },
    {
      title: 'For you',
      links: [
        { label: 'Student sign up', icon: 'school', route: '/auth/register', queryParams: { role: 'student' } },
        { label: 'List your library', icon: 'storefront', route: '/auth/register', queryParams: { role: 'owner' } },
      ],
    },
  ];
}
