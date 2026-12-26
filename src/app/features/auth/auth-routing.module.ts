import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AuthShellComponent } from './auth-shell/auth-shell.component';
import { LoginComponent } from './login/login.component';
import { RegisterComponent } from './register/register.component';
import { PasswordResetComponent } from './password-reset/password-reset.component';

const routes: Routes = [
  {
    path: '',
    component: AuthShellComponent,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'login' },
      { path: 'login', component: LoginComponent, title: 'Sign in · Libzy' },
      { path: 'register', component: RegisterComponent, title: 'Create account · Libzy' },
      { path: 'forgot-password', component: PasswordResetComponent, data: { mode: 'request' }, title: 'Reset password · Libzy' },
      { path: 'reset-password', component: PasswordResetComponent, data: { mode: 'reset' }, title: 'Choose a new password · Libzy' },
    ],
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class AuthRoutingModule {}
