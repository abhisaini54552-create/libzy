/** Envelope used by Laravel API resources: `{ data, message }`. */
export interface ApiResponse<T> {
  data: T;
  message?: string;
}

export interface PaginationMeta {
  currentPage: number;
  perPage: number;
  total: number;
  lastPage: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

/** Normalised error shape (matches Laravel's `{ message, errors }` validation payload). */
export interface ApiError {
  status: number;
  message: string;
  errors: Record<string, string[]>;
}

export type QueryParamValue = string | number | boolean;
export type QueryParams = Record<string, QueryParamValue | ReadonlyArray<QueryParamValue>>;
