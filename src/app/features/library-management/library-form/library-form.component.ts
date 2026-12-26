import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { concatMap, filter, finalize, forkJoin, from, map, switchMap, toArray } from 'rxjs';
import { INDIAN_CITIES } from '../../../core/config/app.constants';
import { DAY_LABEL } from '../../../core/utils/opening-hours';
import { DayOfWeek, FACILITY_META, Facility, Library, LibraryDraft, OpeningHours, WEEK_DAYS } from '../../../core/models';
import { LibraryService } from '../../../core/services/library.service';
import { SeatService } from '../../../core/services/seat.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/api-error';
import { AppValidators } from '../../../shared/validators/app-validators';
import { MapMarker } from '../../../shared/components/map-view/map-view.component';

const MAX_IMAGES = 6;
const INDORE_CENTRE = { lat: 22.7196, lng: 75.8577 };
const DEFAULT_HOURS: Omit<OpeningHours, 'day'> = { open: '06:00', close: '22:00', closed: false };

type HoursGroup = FormGroup<{
  day: FormControl<DayOfWeek>;
  open: FormControl<string>;
  close: FormControl<string>;
  closed: FormControl<boolean>;
}>;

/** Add / edit a library listing. Routes: `new` and `:id/edit`. */
@Component({
  selector: 'app-library-form',
  standalone: false,
  templateUrl: './library-form.component.html',
  styleUrl: './library-form.component.scss',
})
export class LibraryFormComponent {
  private readonly libraries = inject(LibraryService);
  private readonly seats = inject(SeatService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly route = inject(ActivatedRoute);

  /** `:id` route param; empty when adding a library. */
  protected readonly id = toSignal(this.route.paramMap.pipe(map((p) => p.get('id') ?? '')), { requireSync: true });

  protected readonly cities = INDIAN_CITIES;
  protected readonly dayLabel = DAY_LABEL;
  protected readonly facilities = (Object.keys(FACILITY_META) as Facility[]).map((key) => ({ key, ...FACILITY_META[key] }));
  protected readonly maxImages = MAX_IMAGES;

  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly uploading = signal(false);
  protected readonly customLayout = signal(false);
  protected readonly existing = signal<Library | null>(null);
  protected readonly isEdit = computed(() => !!this.id());

  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(3), Validators.maxLength(80)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(30), Validators.maxLength(1000)] }),
    phone: new FormControl('', { nonNullable: true, validators: [Validators.required, AppValidators.indianPhone] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    address: new FormGroup({
      line1: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120)] }),
      area: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(60)] }),
      city: new FormControl('Indore', { nonNullable: true, validators: [Validators.required] }),
      state: new FormControl('Madhya Pradesh', { nonNullable: true, validators: [Validators.required] }),
      pincode: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[1-9]\d{5}$/)] }),
    }),
    lat: new FormControl(INDORE_CENTRE.lat, { nonNullable: true, validators: [Validators.required, Validators.min(6), Validators.max(37)] }),
    lng: new FormControl(INDORE_CENTRE.lng, { nonNullable: true, validators: [Validators.required, Validators.min(68), Validators.max(98)] }),
    facilities: new FormControl<Facility[]>([], { nonNullable: true }),
    isOpen24x7: new FormControl(false, { nonNullable: true }),
    hours: new FormArray<HoursGroup>(WEEK_DAYS.map((day) => this.hoursGroup({ day, ...DEFAULT_HOURS }))),
    totalSeats: new FormControl(40, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(500)] }),
    pricePerDay: new FormControl(80, { nonNullable: true, validators: [Validators.required, Validators.min(10), Validators.max(5000)] }),
    pricePerMonth: new FormControl(1500, { nonNullable: true, validators: [Validators.required, Validators.min(100), Validators.max(50000)] }),
    images: new FormControl<string[]>([], { nonNullable: true, validators: [Validators.required] }),
    tags: new FormControl('', { nonNullable: true }),
  });

  protected readonly coords = signal(INDORE_CENTRE);
  protected readonly marker = computed<MapMarker[]>(() => [{ id: 'pin', label: this.form.controls.name.value || 'Your library', ...this.coords() }]);
  protected readonly mapsLink = computed(() => `https://www.google.com/maps?q=${this.coords().lat},${this.coords().lng}`);

  constructor() {
    toObservable(this.id)
      .pipe(
        filter((id): id is string => !!id),
        switchMap((id) => {
          this.loading.set(true);
          this.loadError.set(null);
          return forkJoin({ library: this.libraries.getById(id), custom: this.seats.hasCustomLayout(id) }).pipe(
            finalize(() => this.loading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ library, custom }) => this.fill(library, custom),
        error: (err: unknown) => this.loadError.set(errorMessage(err)),
      });

    for (const ctrl of [this.form.controls.lat, this.form.controls.lng]) {
      ctrl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
        const { lat, lng } = this.form.getRawValue();
        if (this.form.controls.lat.valid && this.form.controls.lng.valid) this.coords.set({ lat, lng });
      });
    }
    this.form.controls.isOpen24x7.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((on) => {
      if (on) this.form.controls.hours.disable();
      else this.form.controls.hours.enable();
    });
  }

  protected get hours(): HoursGroup[] {
    return this.form.controls.hours.controls;
  }

  protected hasFacility(key: Facility): boolean {
    return this.form.controls.facilities.value.includes(key);
  }

  protected toggleFacility(key: Facility): void {
    const ctrl = this.form.controls.facilities;
    ctrl.setValue(this.hasFacility(key) ? ctrl.value.filter((f) => f !== key) : [...ctrl.value, key]);
    ctrl.markAsDirty();
  }

  protected copyMondayToAll(): void {
    const { open, close, closed } = this.hours[0].getRawValue();
    this.hours.slice(1).forEach((g) => g.patchValue({ open, close, closed }));
    this.form.markAsDirty();
  }

  protected onImagesPicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    const room = MAX_IMAGES - this.form.controls.images.value.length;
    if (!files.length) return;
    if (room <= 0) {
      this.toast.warning(`You can add up to ${MAX_IMAGES} photos. Remove one first.`);
      return;
    }
    if (files.length > room) this.toast.info(`Only the first ${room} photo${room === 1 ? '' : 's'} will be added.`);
    this.uploading.set(true);
    from(files.slice(0, room))
      .pipe(
        concatMap((file) => this.libraries.uploadImage(file)),
        toArray(),
        finalize(() => this.uploading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (urls) => {
          const ctrl = this.form.controls.images;
          ctrl.setValue([...ctrl.value, ...urls]);
          ctrl.markAsDirty();
          this.toast.success(`${urls.length} photo${urls.length === 1 ? '' : 's'} added.`);
        },
        error: (err: unknown) => this.toast.error(errorMessage(err)),
      });
  }

  protected removeImage(index: number): void {
    const ctrl = this.form.controls.images;
    ctrl.setValue(ctrl.value.filter((_, i) => i !== index));
    ctrl.markAsDirty();
  }

  protected makeCover(index: number): void {
    const ctrl = this.form.controls.images;
    const list = [...ctrl.value];
    const [picked] = list.splice(index, 1);
    ctrl.setValue([picked, ...list]);
    ctrl.markAsDirty();
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.error('Please fix the highlighted fields.');
      return;
    }
    this.saving.set(true);
    const draft = this.toDraft();
    const id = this.id();
    const request$ = id ? this.libraries.update(id, draft) : this.libraries.create(draft);
    request$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (library) => {
        this.form.markAsPristine();
        this.toast.success(id ? `${library.name} was updated.` : `${library.name} was added. We will verify it within 2 working days.`);
        void this.router.navigate(['/owner/libraries']);
      },
      error: (err: unknown) => this.toast.error(errorMessage(err)),
    });
  }

  private toDraft(): LibraryDraft {
    const v = this.form.getRawValue();
    return {
      name: v.name.trim(),
      description: v.description.trim(),
      phone: v.phone,
      email: v.email.trim(),
      address: v.address,
      location: { lat: v.lat, lng: v.lng },
      facilities: v.facilities,
      isOpen24x7: v.isOpen24x7,
      openingHours: v.isOpen24x7
        ? WEEK_DAYS.map((day) => ({ day, open: '00:00', close: '23:59', closed: false }))
        : v.hours,
      totalSeats: v.totalSeats,
      pricePerDay: v.pricePerDay,
      pricePerMonth: v.pricePerMonth,
      coverImage: v.images[0] ?? '',
      images: v.images,
      tags: v.tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8),
    };
  }

  private fill(library: Library, custom: boolean): void {
    this.existing.set(library);
    this.customLayout.set(custom);
    const images = library.images.length ? library.images : [library.coverImage].filter(Boolean);
    this.form.reset({
      name: library.name,
      description: library.description,
      phone: library.phone,
      email: library.email,
      address: library.address,
      lat: library.location.lat,
      lng: library.location.lng,
      facilities: library.facilities,
      isOpen24x7: library.isOpen24x7,
      totalSeats: library.totalSeats,
      pricePerDay: library.pricePerDay,
      pricePerMonth: library.pricePerMonth,
      images: images.includes(library.coverImage) || !library.coverImage ? images : [library.coverImage, ...images],
      tags: library.tags.join(', '),
    });
    this.hours.forEach((group) => {
      const day = group.controls.day.value;
      const found = library.openingHours.find((h) => h.day === day);
      group.reset(found ?? { day, ...DEFAULT_HOURS });
    });
    if (library.isOpen24x7) this.form.controls.hours.disable();
    if (custom) this.form.controls.totalSeats.disable();
    this.coords.set(library.location);
  }

  private hoursGroup(h: OpeningHours): HoursGroup {
    return new FormGroup({
      day: new FormControl(h.day, { nonNullable: true }),
      open: new FormControl(h.open, { nonNullable: true, validators: [Validators.required] }),
      close: new FormControl(h.close, { nonNullable: true, validators: [Validators.required] }),
      closed: new FormControl(h.closed, { nonNullable: true }),
    });
  }
}
