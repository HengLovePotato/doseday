import { type ReactNode, useState } from 'react';
import type { RefillStatus, SlotStatus } from '../api/types';
import { errorMessage } from '../api/client';
import { AlertIcon } from './icons';

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-3 py-16 text-sm text-slate-500"
    >
      <span className="size-5 animate-spin rounded-full border-2 border-slate-300 border-t-brand-700" />
      {label}
    </div>
  );
}

export function ErrorNotice({ error, className = '' }: { error: unknown; className?: string }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className={`flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 ${className}`}
    >
      <AlertIcon size={18} className="mt-0.5 shrink-0" />
      <span>{errorMessage(error)}</span>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <h2 className="text-lg font-semibold text-slate-800">{title}</h2>
      {children && <p className="mt-2 max-w-md text-sm text-slate-500">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ColourDot({ colour, size = 12 }: { colour: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block shrink-0 rounded-full"
      style={{ backgroundColor: colour, width: size, height: size }}
    />
  );
}

const SLOT_BADGES: Record<SlotStatus, { label: string; className: string }> = {
  upcoming: { label: 'Upcoming', className: 'bg-slate-100 text-slate-600' },
  due: { label: 'Due now', className: 'bg-amber-100 text-amber-800' },
  taken: { label: 'Taken', className: 'bg-emerald-100 text-emerald-800' },
  taken_late: {
    label: 'Taken late',
    className: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  },
  skipped: { label: 'Skipped', className: 'bg-slate-200 text-slate-700' },
  missed: { label: 'Missed', className: 'bg-red-100 text-red-700' },
};

export function SlotBadge({ status }: { status: SlotStatus }) {
  const badge = SLOT_BADGES[status];
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}>
      {badge.label}
    </span>
  );
}

const REFILL_BADGES: Record<RefillStatus, { label: string; className: string }> = {
  out: { label: 'Out of stock', className: 'bg-red-100 text-red-700' },
  refill_now: { label: 'Refill now', className: 'bg-orange-100 text-orange-800' },
  soon: { label: 'Refill soon', className: 'bg-amber-100 text-amber-800' },
  ok: { label: 'Stocked', className: 'bg-emerald-100 text-emerald-800' },
  no_schedule: { label: 'No schedule', className: 'bg-slate-100 text-slate-600' },
};

export function RefillBadge({ status }: { status: RefillStatus }) {
  const badge = REFILL_BADGES[status];
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${badge.className}`}
    >
      {badge.label}
    </span>
  );
}

/** A destructive button that asks for an inline second click instead of a browser dialog. */
export function ConfirmButton({
  label,
  confirmLabel = 'Yes, continue',
  prompt,
  onConfirm,
  pending,
  className = 'btn-danger',
}: {
  label: string;
  confirmLabel?: string;
  prompt: string;
  onConfirm: () => void;
  pending?: boolean;
  className?: string;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className={className} onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2 rounded-xl bg-red-50 px-3 py-1.5 text-sm text-red-800">
      <span>{prompt}</span>
      <button
        type="button"
        className="btn bg-red-700 px-3 py-1 text-white hover:bg-red-800"
        disabled={pending}
        onClick={onConfirm}
      >
        {confirmLabel}
      </button>
      <button type="button" className="btn-ghost px-2 py-1" onClick={() => setAsking(false)}>
        Cancel
      </button>
    </span>
  );
}

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="field-label">
        {label}
      </label>
      {children}
      {error ? (
        <p className="mt-1 text-xs text-red-700">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

/** A circular progress indicator for "n of m doses taken". */
export function ProgressRing({
  value,
  total,
  size = 112,
}: {
  value: number;
  total: number;
  size?: number;
}) {
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const fraction = total === 0 ? 0 : Math.min(1, value / total);
  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${value} of ${total} doses taken`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="currentColor"
          strokeWidth={stroke}
          fill="none"
          className="text-brand-100"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="currentColor"
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - fraction)}
          className="text-brand-600 transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold text-slate-900">
          {value}
          <span className="text-base font-medium text-slate-400">/{total}</span>
        </span>
        <span className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">
          taken
        </span>
      </div>
    </div>
  );
}
