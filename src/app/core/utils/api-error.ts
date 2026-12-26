import { HttpErrorResponse } from '@angular/common/http';
import { ApiError } from '../models';

const DEFAULT_MESSAGES: Readonly<Record<number, string>> = {
  0: 'Unable to reach the server. Please check your internet connection.',
  400: 'The request could not be processed.',
  401: 'Your session has expired. Please sign in again.',
  403: 'You do not have permission to perform this action.',
  404: 'The requested resource was not found.',
  422: 'Please correct the highlighted fields.',
  429: 'Too many requests. Please slow down and try again.',
  500: 'Something went wrong on our side. Please try again later.',
  503: 'The service is temporarily unavailable.',
};

export function createApiError(
  status: number,
  message: string,
  errors: Record<string, string[]> = {},
): ApiError {
  return { status, message, errors };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isApiError(value: unknown): value is ApiError {
  return isRecord(value) && typeof value['status'] === 'number' && typeof value['message'] === 'string' && isRecord(value['errors']);
}

export function defaultErrorMessage(status: number): string {
  return DEFAULT_MESSAGES[status] ?? (status >= 500 ? DEFAULT_MESSAGES[500] : DEFAULT_MESSAGES[400]);
}

export function toApiError(error: HttpErrorResponse): ApiError {
  const body: unknown = error.error;
  if (error.status !== 0 && isRecord(body)) {
    const message = typeof body['message'] === 'string' ? body['message'] : defaultErrorMessage(error.status);
    const errors = isRecord(body['errors']) ? (body['errors'] as Record<string, string[]>) : {};
    return createApiError(error.status, message, errors);
  }
  return createApiError(error.status, defaultErrorMessage(error.status));
}

/** Human-readable message for any error thrown by a service. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  return isApiError(error) ? error.message : fallback;
}
