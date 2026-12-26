import { Component } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { AUTH_HIGHLIGHTS } from '../auth.content';

/** Split-screen frame for the sign-in and registration pages. */
@Component({
  selector: 'app-auth-shell',
  standalone: false,
  templateUrl: './auth-shell.component.html',
  styleUrl: './auth-shell.component.scss',
})
export class AuthShellComponent {
  protected readonly appName = environment.appName;
  protected readonly highlights = AUTH_HIGHLIGHTS;
}
