import { Injectable, inject } from '@angular/core';
import { Observable, delay, map, of, shareReplay } from 'rxjs';
import { environment } from '../../../environments/environment';
import { resolveRelativeDates } from '../utils/date';
import { ApiService } from './api.service';
import { StorageService } from './storage.service';

interface Entity {
  id: string;
}

interface ChangeSet {
  upserts: Record<string, Entity>;
  deleted: string[];
}

/**
 * Tiny client-side "database" for the mock API: JSON fixtures from assets/mock-data
 * merged with records created or changed in this browser (persisted in localStorage).
 * Only used while `environment.useMockApi` is true; real services call Laravel instead.
 */
@Injectable({ providedIn: 'root' })
export class MockDbService {
  private readonly api = inject(ApiService);
  private readonly storage = inject(StorageService);
  private readonly memory = new Map<string, ChangeSet>();
  /** Seed files are read once per session; changes are layered on top each time. */
  private readonly seeds = new Map<string, Observable<unknown[]>>();

  list<T extends Entity>(collection: string): Observable<T[]> {
    let seed$ = this.seeds.get(collection);
    if (!seed$) {
      seed$ = this.api.mock<unknown[]>(collection).pipe(shareReplay({ bufferSize: 1, refCount: false }));
      this.seeds.set(collection, seed$);
    }
    return (seed$ as Observable<T[]>).pipe(
      map((seed) => {
        const changes = this.changes(collection);
        const byId = new Map<string, T>(resolveRelativeDates(seed).map((item) => [item.id, item]));
        for (const item of Object.values(changes.upserts)) byId.set(item.id, item as T);
        for (const id of changes.deleted) byId.delete(id);
        return [...byId.values()];
      }),
    );
  }

  save<T extends Entity>(collection: string, item: T): Observable<T> {
    const changes = this.changes(collection);
    changes.upserts[item.id] = item;
    changes.deleted = changes.deleted.filter((id) => id !== item.id);
    this.persist(collection, changes);
    return of(item).pipe(delay(environment.mockLatencyMs));
  }

  remove(collection: string, id: string): Observable<void> {
    const changes = this.changes(collection);
    delete changes.upserts[id];
    if (!changes.deleted.includes(id)) changes.deleted.push(id);
    this.persist(collection, changes);
    return of(undefined).pipe(delay(environment.mockLatencyMs));
  }

  private changes(collection: string): ChangeSet {
    let changes = this.memory.get(collection);
    if (!changes) {
      changes = this.storage.get<ChangeSet>(`mockdb.${collection}`) ?? { upserts: {}, deleted: [] };
      this.memory.set(collection, changes);
    }
    return changes;
  }

  private persist(collection: string, changes: ChangeSet): void {
    this.storage.set(`mockdb.${collection}`, changes);
  }
}
