import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { Membership, SLOT_META } from '../../../core/models';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { MembershipService } from '../../../core/services/membership.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/api-error';
import { daysBetween, todayIso } from '../../../core/utils/date';
import { trackRequest } from '../../../core/utils/request-state';

export interface MembershipView {
  membership: Membership;
  totalDays: number;
  daysLeft: number;
  percentUsed: number;
  upcoming: boolean;
  expiringSoon: boolean;
}

const EXPIRING_SOON_DAYS = 7;

@Component({
  selector: 'app-my-memberships',
  standalone: false,
  templateUrl: './my-memberships.component.html',
  styleUrl: './my-memberships.component.scss',
})
export class MyMembershipsComponent {
  private readonly membershipService = inject(MembershipService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly slotMeta = SLOT_META;
  protected readonly memberships = trackRequest(() => this.membershipService.listMine());
  /** Local edits (auto-renew) layered over the loaded list. */
  private readonly overrides = signal<Record<string, Membership>>({});
  protected readonly updating = signal<string | null>(null);

  private readonly views = computed<MembershipView[]>(() => {
    const today = todayIso();
    const edits = this.overrides();
    return (this.memberships.data() ?? []).map((original) => {
      const m = edits[original.id] ?? original;
      const totalDays = daysBetween(m.startDate, m.endDate) + 1;
      const upcoming = m.startDate > today;
      const daysLeft = Math.max(0, daysBetween(upcoming ? m.startDate : today, m.endDate) + 1);
      const used = upcoming ? 0 : totalDays - daysLeft;
      return {
        membership: m,
        totalDays,
        daysLeft: m.status === 'active' ? daysLeft : 0,
        percentUsed: m.status === 'active' ? Math.round((used / totalDays) * 100) : 100,
        upcoming,
        expiringSoon: m.status === 'active' && !upcoming && daysLeft <= EXPIRING_SOON_DAYS,
      };
    });
  });

  protected readonly active = computed(() =>
    this.views()
      .filter((v) => v.membership.status === 'active')
      .sort((a, b) => a.membership.endDate.localeCompare(b.membership.endDate)),
  );
  protected readonly past = computed(() =>
    this.views()
      .filter((v) => v.membership.status !== 'active')
      .sort((a, b) => b.membership.endDate.localeCompare(a.membership.endDate)),
  );

  async toggleAutoRenew(view: MembershipView): Promise<void> {
    const m = view.membership;
    const next = !m.autoRenew;
    if (!next) {
      const ok = await this.confirmDialog.ask({
        title: 'Turn off auto-renew?',
        message: `Your ${m.planName} at ${m.libraryName} will end on its expiry date and seat ${m.seatLabel} may be given to someone else.`,
        confirmText: 'Turn off',
        cancelText: 'Keep it on',
        tone: 'danger',
        icon: 'autorenew',
      });
      if (!ok) return;
    }

    this.updating.set(m.id);
    this.membershipService
      .setAutoRenew(m, next)
      .pipe(
        finalize(() => this.updating.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (saved) => {
          this.overrides.update((all) => ({ ...all, [saved.id]: saved }));
          this.toast.success(
            next ? 'Auto-renew turned on' : 'Auto-renew turned off',
            next ? 'We will renew this plan on its expiry date and send a reminder 3 days before.' : undefined,
          );
        },
        error: (err: unknown) => this.toast.error('Could not update', errorMessage(err)),
      });
  }
}
