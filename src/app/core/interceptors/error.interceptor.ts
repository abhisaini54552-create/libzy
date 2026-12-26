import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { toApiError } from '../utils/api-error';
import { SKIP_ERROR_TOAST } from './http-context.tokens';

/** Converts HTTP failures into ApiError objects and reports them consistently. */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const toast = inject(ToastService);
  const auth = inject(AuthService);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) {
        return throwError(() => error);
      }
      const apiError = toApiError(error);

      if (error.status === 401 && auth.isAuthenticated()) {
        auth.logout();
        toast.warning('Session expired', 'Please sign in again.');
      } else if (error.status !== 422 && !req.context.get(SKIP_ERROR_TOAST)) {
        toast.error(error.status === 0 ? 'Connection problem' : 'Request failed', apiError.message);
      }
      return throwError(() => apiError);
    }),
  );
};
