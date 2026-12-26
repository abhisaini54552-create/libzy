import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { AuthRoutingModule } from './auth-routing.module';
import { AuthShellComponent } from './auth-shell/auth-shell.component';
import { LoginComponent } from './login/login.component';
import { RegisterComponent } from './register/register.component';
import { PasswordResetComponent } from './password-reset/password-reset.component';

@NgModule({
  declarations: [AuthShellComponent, LoginComponent, RegisterComponent, PasswordResetComponent],
  imports: [SharedModule, AuthRoutingModule],
})
export class AuthModule {}
