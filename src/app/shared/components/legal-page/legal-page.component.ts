import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

interface PolicySection {
  heading: string;
  paragraphs: string[];
}

@Component({
  selector: 'app-legal-page',
  standalone: false,
  templateUrl: './legal-page.component.html',
  styleUrl: './legal-page.component.scss',
})
export class LegalPageComponent {
  private readonly route = inject(ActivatedRoute);
  protected readonly kind = this.route.snapshot.data['policy'] as 'terms' | 'privacy';
  protected readonly title = computed(() => this.kind === 'terms' ? 'Terms of Service' : 'Privacy Policy');
  protected readonly sections = computed<PolicySection[]>(() => this.kind === 'terms' ? [
    { heading: 'Using Libzy', paragraphs: ['Libzy helps students discover and request study spaces and helps library owners publish and manage their listings. You must provide accurate account information and keep your sign-in credentials private.', 'You may use the platform only for lawful purposes. Do not impersonate another person, disrupt the service, submit misleading listings, or use another person’s account.'] },
    { heading: 'Bookings and payments', paragraphs: ['A booking is subject to seat availability and confirmation by the platform and the library. Prices, applicable taxes, cancellation eligibility, and refund timing are shown during checkout or in your booking details.', 'Payment processing is performed by the configured payment provider. Libzy does not store full card numbers or security codes. Do not submit payment credentials outside the provider’s secure checkout.'] },
    { heading: 'Library listings and reviews', paragraphs: ['Owners are responsible for the accuracy of their listing, facilities, opening hours, pricing, and seat availability. New listings may remain hidden until reviewed.', 'Reviews must describe a genuine experience and must not contain unlawful, abusive, private, or deceptive content. We may moderate or remove content that breaches these terms.'] },
    { heading: 'Availability and changes', paragraphs: ['We work to keep the service available and information current, but do not guarantee uninterrupted access or that every listing is available at all times. We may update these terms and will publish the revised version here. Continued use after an update means you accept the revised terms.'] },
    { heading: 'Contact', paragraphs: ['For questions about these terms or a booking, contact the support address shown in the site footer. These terms are a product draft and should be reviewed by qualified counsel before production use.'] },
  ] : [
    { heading: 'Information we collect', paragraphs: ['We use the details you provide, such as your name, email, phone number, city, preferences, bookings, reviews, and support messages, to operate your account and the services you request.', 'Payment details are handled by the selected payment provider. We receive transaction references and payment status needed to manage bookings, refunds, and receipts; full card details are not stored by Libzy.'] },
    { heading: 'How we use information', paragraphs: ['We use account and booking information to provide library search, reservations, payments, notifications, customer support, and platform safety. We may use aggregated information to understand service performance and improve the product.', 'We do not sell personal information. We share information only with the relevant library for a booking, service providers needed to run the platform, or when required to protect users or comply with law.'] },
    { heading: 'Storage and your choices', paragraphs: ['Some preferences and demo-mode records may be stored in your browser. In production, the backend is expected to store account and service records securely. You can update profile details in the app or contact support to ask about access, correction, or deletion of your information.', 'Keep your password private and sign out on shared devices. No online service can guarantee absolute security, but we take reasonable steps to protect information handled by the platform.'] },
    { heading: 'Updates and contact', paragraphs: ['We may update this policy as the product changes and will post the current version on this page. Contact support using the details in the footer for privacy questions or requests.', 'This policy is a product draft and should be reviewed against applicable privacy laws and actual production data practices before launch.'] },
  ]);
}
