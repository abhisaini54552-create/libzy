import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import {
  DAY_LABEL,
} from '../../../core/utils/opening-hours';
import { DayOfWeek, Subject, SUBJECT_COLORS, SUBJECT_PRIORITY_META, SubjectPriority } from '../../../core/models';
import { PlannerStore } from '../planner.store';

const DAYS: readonly DayOfWeek[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

@Component({
  selector: 'app-planner-subjects',
  standalone: false,
  templateUrl: './planner-subjects.component.html',
  styleUrl: './planner-subjects.component.scss',
})
export class PlannerSubjectsComponent {
  protected readonly store = inject(PlannerStore);

  protected readonly colors = SUBJECT_COLORS;
  protected readonly priorityMeta = SUBJECT_PRIORITY_META;
  protected readonly priorities = Object.keys(SUBJECT_PRIORITY_META) as SubjectPriority[];
  protected readonly days = DAYS.map((d) => ({ value: d, label: DAY_LABEL[d] }));
  protected readonly blockOptions = [30, 45, 60, 90];
  protected readonly breakOptions = [0, 5, 10, 15];

  protected readonly editingId = signal<string | null>(null);
  protected readonly subjectForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(40)] }),
    weeklyHours: new FormControl(5, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(40)] }),
    priority: new FormControl<SubjectPriority>('medium', { nonNullable: true }),
    color: new FormControl(SUBJECT_COLORS[0], { nonNullable: true }),
  });

  protected readonly settingsForm = new FormGroup({
    dailyHours: new FormControl(6, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(14)] }),
    startTime: new FormControl('08:00', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^([01]\d|2[0-3]):[0-5]\d$/)] }),
    restDay: new FormControl<DayOfWeek | ''>('', { nonNullable: true }),
    blockMinutes: new FormControl(60, { nonNullable: true }),
    breakMinutes: new FormControl(10, { nonNullable: true }),
  });

  protected readonly subjects = computed(() => this.store.plan()?.subjects ?? []);
  protected readonly capacity = computed(() => {
    const s = this.store.plan()?.settings;
    if (!s) return { available: 0, requested: 0 };
    const studyDays = s.restDay ? 6 : 7;
    const blocksPerDay = Math.floor((s.dailyHours * 60) / s.blockMinutes);
    return {
      available: Math.round(((blocksPerDay * s.blockMinutes) / 60) * studyDays * 10) / 10,
      requested: this.subjects().reduce((sum, sub) => sum + sub.weeklyHours, 0),
    };
  });

  constructor() {
    // Load saved settings into the form once the plan is available.
    effect(() => {
      const settings = this.store.plan()?.settings;
      if (settings && this.settingsForm.pristine) {
        untracked(() => this.settingsForm.reset({ ...settings, restDay: settings.restDay ?? '' }));
      }
    });
  }

  edit(subject: Subject): void {
    this.editingId.set(subject.id);
    this.subjectForm.reset({ name: subject.name, weeklyHours: subject.weeklyHours, priority: subject.priority, color: subject.color });
  }

  cancelEdit(): void {
    this.editingId.set(null);
    const used = new Set(this.subjects().map((s) => s.color));
    this.subjectForm.reset({ name: '', weeklyHours: 5, priority: 'medium', color: SUBJECT_COLORS.find((c) => !used.has(c)) ?? SUBJECT_COLORS[0] });
  }

  saveSubject(): void {
    const name = this.subjectForm.controls.name.value.trim();
    const duplicate = this.subjects().some((s) => s.name.toLowerCase() === name.toLowerCase() && s.id !== this.editingId());
    if (duplicate) this.subjectForm.controls.name.setErrors({ server: 'You already have a subject with this name.' });
    if (this.subjectForm.invalid) {
      this.subjectForm.markAllAsTouched();
      return;
    }
    const v = this.subjectForm.getRawValue();
    this.store.saveSubject({ ...v, name, weeklyHours: Number(v.weeklyHours), id: this.editingId() ?? undefined });
    this.cancelEdit();
  }

  saveSettings(): void {
    if (this.settingsForm.invalid) {
      this.settingsForm.markAllAsTouched();
      return;
    }
    const v = this.settingsForm.getRawValue();
    this.store.saveSettings({
      dailyHours: Number(v.dailyHours),
      startTime: v.startTime,
      restDay: v.restDay || null,
      blockMinutes: Number(v.blockMinutes),
      breakMinutes: Number(v.breakMinutes),
    });
    this.settingsForm.markAsPristine();
  }
}
