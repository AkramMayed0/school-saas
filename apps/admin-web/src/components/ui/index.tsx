import React from 'react';
import { AlertCircle, Inbox, Loader2, X } from 'lucide-react';

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}) {
  const base =
    'inline-flex items-center justify-center gap-1.5 font-medium rounded-[4px] transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-academic-primary';
  const sizes = {
    sm: 'h-8 px-2.5 text-xs',
    md: 'h-9 px-3.5 text-[13px]',
  };
  const variants = {
    primary:
      'bg-academic-primary text-white hover:bg-academic-primary-hover border border-academic-primary',
    secondary:
      'bg-academic-surface text-academic-text border border-academic-border hover:bg-academic-bg',
    ghost:
      'bg-transparent text-academic-muted hover:text-academic-text hover:bg-academic-selected/60 border border-transparent',
    danger:
      'bg-white text-red-700 border border-red-200 hover:bg-red-50 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900/60 dark:hover:bg-red-950/70',
  };

  return (
    <button
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Input({
  className = '',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`h-9 w-full rounded-[4px] border border-academic-border bg-academic-surface px-3 text-[13px] text-academic-text placeholder:text-academic-muted/70 transition-colors duration-150 focus:border-academic-primary focus:outline-none disabled:bg-academic-bg disabled:cursor-not-allowed ${className}`}
      {...props}
    />
  );
}

export function Select({
  className = '',
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`h-9 w-full rounded-[4px] border border-academic-border bg-academic-surface px-2.5 text-[13px] text-academic-text transition-colors duration-150 focus:border-academic-primary focus:outline-none disabled:bg-academic-bg ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

export function Badge({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: 'primary' | 'accent' | 'neutral' | 'danger';
  children: React.ReactNode;
  className?: string;
}) {
  const tones = {
    primary: 'bg-academic-selected text-academic-primary border-academic-primary/20',
    accent: 'bg-[#F7F3EA] text-[#846E3E] border-academic-accent/30',
    neutral: 'bg-academic-bg text-academic-muted border-academic-border',
    danger: 'bg-red-50 text-red-700 border-red-200',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-[4px] border text-[11px] font-medium leading-4 ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Surface({
  className = '',
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      {...props}
      className={`bg-academic-surface border border-academic-border rounded-[6px] ${className}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-academic-border">
      <div>
        <h1 className="text-[18px] font-semibold text-academic-text tracking-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="text-[13px] text-academic-muted mt-0.5">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-center gap-2 px-3 py-2 rounded-[4px] border border-red-200 bg-red-50 text-red-800 text-[13px]"
    >
      <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
      <span>{message}</span>
    </div>
  );
}

export function LoadingState({ label = 'جاري التحميل...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-academic-muted">
      <Loader2 className="w-4 h-4 animate-spin text-academic-primary" strokeWidth={1.75} />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-10 px-4 text-center border border-dashed border-academic-border rounded-[6px] bg-academic-surface">
      <Inbox className="w-5 h-5 text-academic-muted mb-2" strokeWidth={1.5} />
      <p className="text-[13px] font-medium text-academic-text">{title}</p>
      {description && (
        <p className="text-[12px] text-academic-muted mt-0.5 max-w-sm">
          {description}
        </p>
      )}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'تأكيد الحذف',
  cancelLabel = 'إلغاء',
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 !mt-0 z-[70] flex items-center justify-center bg-black/30 p-4">
      <Surface className="w-full max-w-sm p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-[4px] bg-red-50 border border-red-200 text-red-700 flex items-center justify-center shrink-0">
            <AlertCircle className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="text-[14px] font-semibold text-academic-text">{title}</h3>
            <p className="text-[12px] text-academic-muted mt-1 leading-relaxed">{message}</p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-academic-border">
          <Button type="button" size="sm" variant="secondary" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button type="button" size="sm" variant="danger" onClick={onConfirm} disabled={loading}>
            {loading ? '...' : confirmLabel}
          </Button>
        </div>
      </Surface>
    </div>
  );
}

export function Drawer({
  open,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  onClose,
  footer,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const closeRef = React.useRef(onClose);
  React.useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  React.useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 !mt-0 z-50 flex justify-end bg-black/25"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={`w-full ${maxWidthClass} bg-academic-surface h-full border-s border-academic-border flex flex-col`}
      >
        <div className="px-5 py-4 border-b border-academic-border flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-semibold text-academic-text">{title}</h2>
            {subtitle && (
              <p className="text-[12px] font-mono text-academic-muted mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[4px] border border-academic-border text-academic-muted hover:text-academic-text"
            aria-label="Close"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-5">{children}</div>
        {footer && (
          <div className="shrink-0 px-5 py-3 border-t border-academic-border bg-academic-surface">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  maxWidthClass = 'max-w-sm',
  overflowClass = 'overflow-y-auto',
  manageFocus = false,
  closeLabel = 'Close',
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  overflowClass?: string;
  manageFocus?: boolean;
  closeLabel?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const dialog = React.useRef<HTMLDivElement>(null);
  const close = React.useRef(onClose);
  const titleId = React.useId();
  React.useEffect(() => { close.current = onClose; }, [onClose]);
  React.useEffect(() => {
    const panel = dialog.current;
    if (!open || !manageFocus || !panel) return;
    const previous = document.activeElement;
    const focusable = () => Array.from(panel.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [href]',
    )).filter((element) => element.getClientRects().length > 0);
    panel.focus();
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        close.current();
      }
      if (event.key !== 'Tab') return;
      const [first, ...rest] = focusable();
      const last = rest.at(-1) || first;
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !panel?.contains(document.activeElement))) {
        event.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [open, manageFocus]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-black/25 p-4">
      <div ref={dialog} role={manageFocus ? 'dialog' : undefined} aria-modal={manageFocus || undefined}
        aria-labelledby={manageFocus ? titleId : undefined} tabIndex={manageFocus ? -1 : undefined}
        className={`bg-academic-surface border border-academic-border rounded-[6px] w-full ${maxWidthClass} p-5 space-y-4 max-h-[85vh] flex flex-col`}>
        <div className="flex items-center justify-between border-b border-academic-border pb-3">
          <div>
            <h3 id={titleId} className="text-[14px] font-semibold text-academic-text">{title}</h3>
            {subtitle && <p className="text-[11px] text-academic-muted mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-[4px] border border-academic-border text-academic-muted hover:text-academic-text"
            aria-label={closeLabel}
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
        <div className={`flex-1 ${overflowClass}`}>{children}</div>
      </div>
    </div>
  );
}
