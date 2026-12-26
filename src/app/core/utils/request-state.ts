import { DestroyRef, Signal, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { BehaviorSubject, Observable, Subscription, catchError, combineLatest, map, of, switchMap, tap } from 'rxjs';
import { errorMessage } from './api-error';

export interface RequestHandle<T> {
  readonly data: Signal<T | null>;
  readonly loading: Signal<boolean>;
  readonly error: Signal<string | null>;
  reload(): void;
}

/**
 * Runs an observable request and exposes loading / error / data as signals.
 * Must be called in an injection context (e.g. a component field initializer).
 */
export function trackRequest<T>(source: () => Observable<T>): RequestHandle<T> {
  const destroyRef = inject(DestroyRef);
  const data = signal<T | null>(null);
  const loading = signal(false);
  const error = signal<string | null>(null);
  let subscription: Subscription | undefined;

  const reload = (): void => {
    subscription?.unsubscribe();
    loading.set(true);
    error.set(null);
    subscription = source().subscribe({
      next: (value) => {
        data.set(value);
        loading.set(false);
      },
      error: (err: unknown) => {
        error.set(errorMessage(err));
        loading.set(false);
      },
    });
  };

  destroyRef.onDestroy(() => subscription?.unsubscribe());
  reload();

  return { data: data.asReadonly(), loading: loading.asReadonly(), error: error.asReadonly(), reload };
}

type Outcome<T> = { ok: true; value: T } | { ok: false; error: unknown };

/**
 * Like trackRequest, but re-runs `fetch` whenever the `source` signal changes
 * (cancelling the previous request). Previous data stays visible while reloading.
 */
export function trackRequestFrom<S, T>(source: Signal<S>, fetch: (value: S) => Observable<T>): RequestHandle<T> {
  const destroyRef = inject(DestroyRef);
  const data = signal<T | null>(null);
  const loading = signal(true);
  const error = signal<string | null>(null);
  const retry$ = new BehaviorSubject<void>(undefined);

  combineLatest([toObservable(source), retry$])
    .pipe(
      tap(() => {
        loading.set(true);
        error.set(null);
      }),
      switchMap(([value]) =>
        fetch(value).pipe(
          map((result): Outcome<T> => ({ ok: true, value: result })),
          catchError((err: unknown) => of<Outcome<T>>({ ok: false, error: err })),
        ),
      ),
      takeUntilDestroyed(destroyRef),
    )
    .subscribe((outcome) => {
      if (outcome.ok) {
        data.set(outcome.value);
      } else {
        error.set(errorMessage(outcome.error));
      }
      loading.set(false);
    });

  return { data: data.asReadonly(), loading: loading.asReadonly(), error: error.asReadonly(), reload: () => retry$.next() };
}
