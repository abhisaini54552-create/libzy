export type Tone = 'primary' | 'accent' | 'success' | 'warning' | 'danger' | 'neutral';

export interface NavItem {
  label: string;
  icon: string;
  route: string;
  exact?: boolean;
  fragment?: string;
  queryParams?: Record<string, string>;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: number;
  type: ToastType;
  title: string;
  message?: string;
  duration: number;
}

export interface ConfirmDialogConfig {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  tone?: 'primary' | 'danger';
  icon?: string;
}
