import { HttpContextToken } from '@angular/common/http';

/** Set to true to hide the global progress bar for a request (e.g. background polling). */
export const SKIP_LOADER = new HttpContextToken<boolean>(() => false);

/** Set to true when the caller displays its own error message. */
export const SKIP_ERROR_TOAST = new HttpContextToken<boolean>(() => false);
