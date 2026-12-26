import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, finalize, forkJoin, map, of } from 'rxjs';
import { HasUnsavedChanges } from '../../../core/guards/unsaved-changes.guard';
import { Library, OwnerWorkspace, SEAT_CATEGORY_META, SLOT_META, Seat, SeatCategory, TimeSlot } from '../../../core/models';
import { AdminService } from '../../../core/services/admin.service';
import { AuthService } from '../../../core/services/auth.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { OwnerWorkspaceService } from '../../../core/services/owner/owner-workspace.service';
import { SeatService, bookedSeatIds } from '../../../core/services/seat.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/api-error';
import { todayIso } from '../../../core/utils/date';
import { trackRequest, trackRequestFrom } from '../../../core/utils/request-state';
import { addSeats, nextRow, removeSeat, setRowStatus, updateSeat } from '../../../core/utils/seat-editor';
import { SeatPatch } from '../seat-inspector/seat-inspector.component';

const MAX_ADD = 20;

/** Seat plan editor with a live view of bookings on a chosen date and slot. */
@Component({
  selector: 'app-seat-manager',
  standalone: false,
  templateUrl: './seat-manager.component.html',
  styleUrl: './seat-manager.component.scss',
})
export class SeatManagerComponent implements HasUnsavedChanges {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly admin = inject(AdminService);
  private readonly workspaceService = inject(OwnerWorkspaceService);
  private readonly seatService = inject(SeatService);
  private readonly confirm = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);
  protected readonly today = todayIso();

  protected readonly isAdmin = computed(() => this.auth.hasRole(['admin']));
  protected readonly workspace = trackRequest(() =>
    this.isAdmin() ? this.loadAdminWorkspace() : this.workspaceService.load(),
  );
  private readonly queryLibrary = toSignal(this.route.queryParamMap.pipe(map((p) => p.get('library'))), { initialValue: null });

  protected readonly libraries = computed(() => this.workspace.data()?.libraries ?? []);
  protected readonly library = computed<Library | null>(() => {
    const libs = this.libraries();
    return libs.find((l) => l.id === this.queryLibrary()) ?? libs[0] ?? null;
  });

  protected readonly inventory = trackRequestFrom(this.library, (lib) => (lib ? this.seatService.inventory(lib) : of(null)));
  /** Working copy of the seat plan; reset whenever a plan is loaded. */
  protected readonly draft = linkedSignal<Seat[] | null, Seat[]>({ source: this.inventory.data, computation: (seats) => seats ?? [] });
  protected readonly dirty = linkedSignal<Seat[] | null, boolean>({ source: this.inventory.data, computation: () => false });
  protected readonly saving = signal(false);

  protected readonly viewDate = signal(this.today);
  protected readonly viewSlot = signal<TimeSlot>('full-day');
  protected readonly slots = (Object.keys(SLOT_META) as TimeSlot[]).map((value) => ({ value, label: SLOT_META[value].label }));
  protected readonly categories = (Object.keys(SEAT_CATEGORY_META) as SeatCategory[]).map((key) => ({ key, label: SEAT_CATEGORY_META[key].label }));

  private readonly libraryBookings = computed(() => {
    const lib = this.library();
    return lib ? (this.workspace.data()?.bookings ?? []).filter((b) => b.libraryId === lib.id) : [];
  });
  protected readonly studentNames = computed(() => new Map((this.workspace.data()?.students ?? []).map((s) => [s.id, s.name])));

  /** Draft seats with occupancy for the chosen date and slot. */
  protected readonly displaySeats = computed<Seat[]>(() => {
    const lib = this.library();
    if (!lib) return [];
    const booked = bookedSeatIds(this.libraryBookings(), lib.id, this.viewDate(), this.viewSlot());
    return this.draft().map((s) => (s.status !== 'blocked' && booked.has(s.id) ? { ...s, status: 'occupied' } : s));
  });
  protected readonly counts = computed(() => {
    const seats = this.displaySeats();
    return {
      total: seats.length,
      occupied: seats.filter((s) => s.status === 'occupied').length,
      blocked: seats.filter((s) => s.status === 'blocked').length,
      available: seats.filter((s) => s.status === 'available').length,
    };
  });
  protected readonly rows = computed(() => [...new Set(this.draft().map((s) => s.row))].sort());

  protected readonly selectedId = signal<string | null>(null);
  protected readonly selectedSeat = computed(() => this.draft().find((s) => s.id === this.selectedId()) ?? null);
  protected readonly selectedBookings = computed(() => {
    const id = this.selectedId();
    return this.libraryBookings()
      .filter((b) => b.seatId === id && b.status !== 'cancelled' && b.endDate >= this.today)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  });

  protected readonly addForm = new FormGroup({
    row: new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^[A-Za-z]?$/)] }),
    count: new FormControl(5, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(MAX_ADD)] }),
    category: new FormControl<SeatCategory>('standard', { nonNullable: true }),
  });
  protected readonly rowForAction = signal('');
  protected readonly nextRowLetter = computed(() => nextRow(this.draft()));

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  protected async changeLibrary(event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    const id = select.value;
    if (this.dirty() && !(await this.confirmDiscard())) {
      select.value = this.library()?.id ?? '';
      return;
    }
    this.dirty.set(false);
    this.selectedId.set(null);
    void this.router.navigate([], { relativeTo: this.route, queryParams: { library: id }, replaceUrl: true });
  }

  protected onDate(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (value) this.viewDate.set(value);
  }

  protected onSlot(event: Event): void {
    this.viewSlot.set((event.target as HTMLSelectElement).value as TimeSlot);
  }

  protected onRowPick(event: Event): void {
    this.rowForAction.set((event.target as HTMLSelectElement).value);
  }

  protected selectSeat(seat: Seat): void {
    this.selectedId.set(this.selectedId() === seat.id ? null : seat.id);
  }

  protected patchSeat(patch: SeatPatch): void {
    const id = this.selectedId();
    if (!id) return;
    this.edit(updateSeat(this.draft(), id, patch));
  }

  protected async removeSelected(seat: Seat): Promise<void> {
    if (this.selectedBookings().length) {
      this.toast.warning(`Seat ${seat.label} has current or upcoming bookings. Block it instead of removing it.`);
      return;
    }
    const ok = await this.confirm.ask({
      title: `Remove seat ${seat.label}?`,
      message: 'The seat disappears from your plan once you save.',
      confirmText: 'Remove seat',
      tone: 'danger',
      icon: 'delete',
    });
    if (!ok) return;
    this.selectedId.set(null);
    this.edit(removeSeat(this.draft(), seat.id));
  }

  protected addSeatsToPlan(): void {
    const lib = this.library();
    if (!lib) return;
    if (this.addForm.invalid) {
      this.addForm.markAllAsTouched();
      return;
    }
    const { row: enteredRow, count, category } = this.addForm.getRawValue();
    const row = enteredRow.trim().toUpperCase() || this.nextRowLetter();
    if (!row) {
      this.toast.error('All row letters A–Z are in use. Enter an existing row letter to add more seats.');
      return;
    }
    this.edit(addSeats(this.draft(), lib.id, row, count, category));
    this.toast.success(`${count} seat${count === 1 ? '' : 's'} added to row ${row}. Save to publish.`);
  }

  protected setRow(blocked: boolean): void {
    const row = this.rowForAction();
    if (!row) {
      this.toast.info('Choose a row first.');
      return;
    }
    this.edit(setRowStatus(this.draft(), row, blocked));
  }

  protected save(): void {
    const lib = this.library();
    if (!lib || !this.dirty()) return;
    if (!this.draft().length) {
      this.toast.error('A library needs at least one seat.');
      return;
    }
    this.saving.set(true);
    this.seatService
      .saveInventory(lib, this.draft())
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (seats) => {
          this.dirty.set(false);
          this.toast.success(`Seat plan saved: ${seats.length} seats at ${lib.name}.`);
        },
        error: (err: unknown) => this.toast.error(errorMessage(err)),
      });
  }

  protected async discard(): Promise<void> {
    if (!(await this.confirmDiscard())) return;
    this.draft.set(this.inventory.data() ?? []);
    this.dirty.set(false);
    this.selectedId.set(null);
  }

  private edit(seats: Seat[]): void {
    this.draft.set(seats);
    this.dirty.set(true);
  }

  private loadAdminWorkspace(): Observable<OwnerWorkspace> {
    return forkJoin({
      libraries: this.admin.listAllLibraries(),
      bookings: this.admin.listAllBookings(),
    }).pipe(map(({ libraries, bookings }) => ({ libraries, bookings, payments: [], memberships: [], students: [] })));
  }

  private confirmDiscard(): Promise<boolean> {
    return this.confirm.ask({
      title: 'Discard unsaved changes?',
      message: 'Your changes to this seat plan have not been saved.',
      confirmText: 'Discard',
      tone: 'danger',
    });
  }
}
