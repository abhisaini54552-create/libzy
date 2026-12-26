import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, delay } from 'rxjs';
import { environment } from '../../../environments/environment';
import { QueryParams } from '../models';

export interface RequestOptions {
  params?: QueryParams;
  context?: HttpContext;
}

/** Thin wrapper around HttpClient bound to the Laravel API base URL. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl.replace(/\/+$/, '');

  get useMock(): boolean {
    return environment.useMockApi;
  }

  get<T>(path: string, options: RequestOptions = {}): Observable<T> {
    return this.http.get<T>(this.url(path), this.httpOptions(options));
  }

  post<T>(path: string, body: unknown, options: RequestOptions = {}): Observable<T> {
    return this.http.post<T>(this.url(path), body, this.httpOptions(options));
  }

  put<T>(path: string, body: unknown, options: RequestOptions = {}): Observable<T> {
    return this.http.put<T>(this.url(path), body, this.httpOptions(options));
  }

  patch<T>(path: string, body: unknown, options: RequestOptions = {}): Observable<T> {
    return this.http.patch<T>(this.url(path), body, this.httpOptions(options));
  }

  delete<T>(path: string, options: RequestOptions = {}): Observable<T> {
    return this.http.delete<T>(this.url(path), this.httpOptions(options));
  }

  /** Loads a JSON fixture from `assets/mock-data/<file>.json` with simulated latency. */
  mock<T>(file: string, options: Pick<RequestOptions, 'context'> = {}): Observable<T> {
    return this.http
      .get<T>(`${environment.mockDataPath}/${file}.json`, { context: options.context })
      .pipe(delay(environment.mockLatencyMs));
  }

  private url(path: string): string {
    return `${this.baseUrl}/${path.replace(/^\/+/, '')}`;
  }

  private httpOptions({ params, context }: RequestOptions): { params?: HttpParams; context?: HttpContext } {
    return { params: params ? new HttpParams({ fromObject: params }) : undefined, context };
  }
}
