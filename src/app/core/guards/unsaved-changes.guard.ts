import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { ConfirmDialogService } from '../services/confirm-dialog.service';

/** Implemented by pages that hold edits not yet saved. */
export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/** Asks before leaving a page with unsaved edits. */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) => {
  if (!component.hasUnsavedChanges()) return true;
  return inject(ConfirmDialogService).ask({
    title: 'Discard unsaved changes?',
    message: 'You have changes that have not been saved. Leave this page and lose them?',
    confirmText: 'Discard changes',
    cancelText: 'Keep editing',
    tone: 'danger',
    icon: 'warning',
  });
};
