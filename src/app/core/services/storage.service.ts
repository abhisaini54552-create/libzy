import { Injectable } from '@angular/core';

export type StorageArea = 'local' | 'session';

/** Typed, failure-tolerant wrapper around Web Storage. */
@Injectable({ providedIn: 'root' })
export class StorageService {
  private readonly prefix = 'sl.';
  private readonly memory = new Map<string, string>();

  get<T>(key: string, area: StorageArea = 'local'): T | null {
    const storageKey = this.prefix + key;
    try {
      const raw = this.storage(area).getItem(storageKey);
      if (raw !== null) return JSON.parse(raw) as T;
    } catch {
      // Use the in-memory copy when browser storage is unavailable.
    }
    const fallback = this.memory.get(`${area}:${storageKey}`);
    if (fallback === undefined) return null;
    try {
      return JSON.parse(fallback) as T;
    } catch {
      return null;
    }
  }

  set<T>(key: string, value: T, area: StorageArea = 'local'): void {
    const storageKey = this.prefix + key;
    const serialized = JSON.stringify(value);
    if (serialized === undefined) {
      this.remove(key);
      return;
    }
    try {
      this.storage(area).setItem(storageKey, serialized);
      this.memory.delete(`${area}:${storageKey}`);
    } catch {
      this.memory.set(`${area}:${storageKey}`, serialized);
    }
  }

  remove(key: string): void {
    this.memory.delete(`local:${this.prefix + key}`);
    this.memory.delete(`session:${this.prefix + key}`);
    try {
      localStorage.removeItem(this.prefix + key);
    } catch {
      // Browser storage may be disabled.
    }
    try {
      sessionStorage.removeItem(this.prefix + key);
    } catch {
      // Browser storage may be disabled.
    }
  }

  private storage(area: StorageArea): Storage {
    return area === 'local' ? localStorage : sessionStorage;
  }
}
