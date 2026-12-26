import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { UserRole } from '../models';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';

/** Restricts a route to the roles listed in `data.roles`. Use after authGuard. */
export const roleGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const allowed = (route.data['roles'] as UserRole[] | undefined) ?? [];

  if (allowed.length === 0 || auth.hasRole(allowed)) {
    return true;
  }
  inject(ToastService).warning('Access denied', 'That area is not available for your account.');
  return inject(Router).parseUrl(auth.homeRoute());
};
