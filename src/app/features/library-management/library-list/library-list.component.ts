import { Component, computed, inject, signal } from '@angular/core';
import { Library } from '../../../core/models';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { LibraryService } from '../../../core/services/library.service';
import { OwnerWorkspaceService } from '../../../core/services/owner/owner-workspace.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/api-error';
import { todayIso } from '../../../core/utils/date';
import { occupiedSeats } from '../../../core/utils/owner-analytics';
import { trackRequest } from '../../../core/utils/request-state';

interface LibraryRow {
  library: Library;
  activeMemberships: number;
  occupiedToday: number;
}

@Component({
  selector: 'app-library-list',
  standalone: false,
  templateUrl: './library-list.component.html',
  styleUrl: './library-list.component.scss',
})
export class LibraryListComponent {
  private readonly workspaceService = inject(OwnerWorkspaceService);
  private readonly libraries = inject(LibraryService);
  private readonly confirm = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);
  private readonly today = todayIso();

  protected readonly workspace = trackRequest(() => this.workspaceService.load());
  protected readonly deletingId = signal<string | null>(null);

  protected readonly rows = computed<LibraryRow[]>(() => {
    const ws = this.workspace.data();
    if (!ws) return [];
    return ws.libraries.map((library) => ({
      library,
      activeMemberships: ws.memberships.filter((m) => m.libraryId === library.id && m.status === 'active' && m.endDate >= this.today).length,
      occupiedToday: occupiedSeats(ws.bookings, library.id, this.today),
    }));
  });

  protected async remove(row: LibraryRow): Promise<void> {
    const warning = row.activeMemberships
      ? ` ${row.activeMemberships} student${row.activeMemberships === 1 ? ' has' : 's have'} an active membership here; contact them about refunds first.`
      : '';
    const ok = await this.confirm.ask({
      title: `Delete ${row.library.name}?`,
      message: `The listing will be removed from Libzy and students can no longer book it.${warning} This cannot be undone.`,
      confirmText: 'Delete library',
      tone: 'danger',
      icon: 'delete',
    });
    if (!ok) return;
    this.deletingId.set(row.library.id);
    this.libraries.remove(row.library.id).subscribe({
      next: () => {
        this.deletingId.set(null);
        this.toast.success(`${row.library.name} was deleted.`);
        this.workspace.reload();
      },
      error: (err: unknown) => {
        this.deletingId.set(null);
        this.toast.error(errorMessage(err));
      },
    });
  }
}
