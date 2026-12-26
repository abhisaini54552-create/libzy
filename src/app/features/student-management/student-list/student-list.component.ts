import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';
import { debounceTime } from 'rxjs';
import { OwnerStudentFilter, STUDENT_STATUS_META, StudentMembershipStatus } from '../../../core/models';
import { OwnerWorkspaceService } from '../../../core/services/owner/owner-workspace.service';
import { ToastService } from '../../../core/services/toast.service';
import { todayIso } from '../../../core/utils/date';
import { downloadCsv } from '../../../core/utils/download';
import { paginate } from '../../../core/utils/library-query';
import { filterStudents, studentRoster } from '../../../core/utils/owner-analytics';
import { trackRequest } from '../../../core/utils/request-state';

const PER_PAGE = 10;

@Component({
  selector: 'app-student-list',
  standalone: false,
  templateUrl: './student-list.component.html',
  styleUrl: './student-list.component.scss',
})
export class StudentListComponent {
  private readonly workspaceService = inject(OwnerWorkspaceService);
  private readonly toast = inject(ToastService);
  private readonly today = todayIso();

  protected readonly workspace = trackRequest(() => this.workspaceService.load());
  protected readonly statusMeta = STUDENT_STATUS_META;
  protected readonly statuses = Object.keys(STUDENT_STATUS_META) as StudentMembershipStatus[];

  protected readonly search = new FormControl('', { nonNullable: true });
  private readonly q = toSignal(this.search.valueChanges.pipe(debounceTime(250)), { initialValue: '' });
  protected readonly libraryId = signal<string>('all');
  protected readonly status = signal<StudentMembershipStatus | 'all'>('all');

  private readonly filter = computed<OwnerStudentFilter>(() => ({ q: this.q(), libraryId: this.libraryId(), status: this.status() }));
  protected readonly roster = computed(() => {
    const ws = this.workspace.data();
    return ws ? studentRoster(ws, this.today) : [];
  });
  protected readonly filtered = computed(() => filterStudents(this.roster(), this.filter()));
  /** Back to page 1 whenever the filter changes. */
  protected readonly page = linkedSignal({ source: this.filter, computation: () => 1 });
  protected readonly paged = computed(() => paginate(this.filtered(), this.page(), PER_PAGE));
  protected readonly hasFilters = computed(() => !!this.q() || this.libraryId() !== 'all' || this.status() !== 'all');

  protected readonly summary = computed(() => {
    const r = this.roster();
    return {
      total: r.length,
      active: r.filter((s) => s.status === 'active').length,
      expiring: r.filter((s) => s.status === 'expiring').length,
    };
  });

  protected onLibrary(event: Event): void {
    this.libraryId.set((event.target as HTMLSelectElement).value);
  }

  protected onStatus(event: Event): void {
    this.status.set((event.target as HTMLSelectElement).value as StudentMembershipStatus | 'all');
  }

  protected clearFilters(): void {
    this.search.setValue('');
    this.libraryId.set('all');
    this.status.set('all');
  }

  protected exportCsv(): void {
    const rows = this.filtered();
    if (!rows.length) {
      this.toast.info('There are no students to export with these filters.');
      return;
    }
    downloadCsv(
      `students-${this.today}.csv`,
      ['Name', 'Email', 'Mobile', 'Libraries', 'Membership', 'Membership ends', 'Bookings', 'Total paid (INR)', 'Last booking'],
      rows.map((s) => [
        s.user.name,
        s.user.email,
        s.user.phone,
        s.libraryNames.join('; '),
        STUDENT_STATUS_META[s.status].label,
        s.currentMembership?.endDate ?? '',
        s.bookingsCount,
        s.totalPaid,
        s.lastBookingAt?.slice(0, 10) ?? '',
      ]),
    );
    this.toast.success(`Exported ${rows.length} student${rows.length === 1 ? '' : 's'}.`);
  }
}
