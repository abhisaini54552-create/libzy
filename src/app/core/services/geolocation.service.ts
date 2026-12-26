import { Injectable, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { UserLocation } from '../models';
import { createApiError } from '../utils/api-error';
import { StorageService } from './storage.service';

const STORAGE_KEY = 'user-location';

export const DEFAULT_LOCATION: Readonly<UserLocation> = {
  lat: 22.7196,
  lng: 75.8577,
  label: 'Indore city centre',
  source: 'default',
};

const ERROR_MESSAGES: Readonly<Record<number, string>> = {
  1: 'Location permission was denied. You can enable it in your browser settings.',
  2: 'Your location could not be determined right now.',
  3: 'Finding your location took too long. Please try again.',
};

/** Holds the point distances are measured from: the device location, or Indore by default. */
@Injectable({ providedIn: 'root' })
export class GeolocationService {
  private readonly storage = inject(StorageService);
  private readonly locationState = signal<UserLocation>(this.storage.get<UserLocation>(STORAGE_KEY) ?? DEFAULT_LOCATION);
  readonly location = this.locationState.asReadonly();

  locate(): Observable<UserLocation> {
    return new Observable<UserLocation>((subscriber) => {
      if (!('geolocation' in navigator)) {
        subscriber.error(createApiError(0, 'Location is not supported by this browser.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const location: UserLocation = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            label: 'your location',
            source: 'device',
          };
          this.locationState.set(location);
          this.storage.set(STORAGE_KEY, location);
          subscriber.next(location);
          subscriber.complete();
        },
        (err) => subscriber.error(createApiError(0, ERROR_MESSAGES[err.code] ?? ERROR_MESSAGES[2])),
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 },
      );
    });
  }

  resetToDefault(): void {
    this.locationState.set(DEFAULT_LOCATION);
    this.storage.remove(STORAGE_KEY);
  }
}
