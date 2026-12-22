import type { AsNeeded } from '../api/types';
import { formatClock, formatWhen, quantity } from '../lib/format';
import { ClockIcon, PlusIcon, UndoIcon } from './icons';

/** An as-needed medication with its limits, today's doses and a Log dose button. */
export function AsNeededCard({
  item,
  timezone,
  today,
  isToday,
  onLog,
  onUndo,
  pending = false,
}: {
  item: AsNeeded;
  timezone: string;
  today: string;
  isToday: boolean;
  onLog: () => void;
  onUndo: (doseId: string) => void;
  pending?: boolean;
}) {
  const used = Math.min(item.takenInLast24h, item.maxPerDay);
  return (
    <article aria-label={`${item.medicationName} as needed`} className="card overflow-hidden">
      <div className="h-1.5" style={{ backgroundColor: item.colour }} />
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold text-slate-900">
              {item.medicationName}{' '}
              {item.strength && (
                <span className="text-sm font-normal text-slate-500">{item.strength}</span>
              )}
            </h3>
            <p className="text-sm text-slate-600">
              {quantity(item.amount, item.unit)} · max {item.maxPerDay} in 24 h
              {item.minHoursBetween > 0 && ` · ${item.minHoursBetween} h apart`}
            </p>
            {item.instructions && <p className="text-xs text-slate-500">{item.instructions}</p>}
          </div>
          {isToday && (
            <button
              type="button"
              className="btn-primary shrink-0"
              disabled={pending || !item.allowedNow}
              onClick={onLog}
            >
              <PlusIcon size={16} /> Log dose
            </button>
          )}
        </div>
        <div>
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              {item.takenInLast24h} of {item.maxPerDay} in the last 24 h
            </span>
            {item.lastTakenAt && <span>Last {formatWhen(item.lastTakenAt, timezone, today)}</span>}
          </div>
          <div className="mt-1 flex gap-1" aria-hidden="true">
            {Array.from({ length: item.maxPerDay }, (_, i) => (
              <span
                key={i}
                className={`h-1.5 flex-1 rounded-full ${i < used ? 'bg-brand-600' : 'bg-slate-200'}`}
              />
            ))}
          </div>
        </div>
        {isToday && !item.allowedNow && item.nextAllowedAt && (
          <p className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-sm text-amber-800">
            <ClockIcon size={16} /> Next dose allowed{' '}
            {formatWhen(item.nextAllowedAt, timezone, today)}
          </p>
        )}
        {item.todaysDoses.length > 0 && (
          <ul className="divide-y divide-slate-100 rounded-xl bg-slate-50 text-sm">
            {item.todaysDoses.map((dose) => (
              <li key={dose.id} className="flex items-center justify-between px-3 py-1.5">
                <span>
                  {formatClock(dose.takenAt!, timezone)} · {quantity(dose.amount, item.unit)}
                  {dose.note && <span className="text-slate-500"> · {dose.note}</span>}
                </span>
                {isToday && (
                  <button
                    type="button"
                    className="btn-ghost px-2 py-1 text-xs"
                    disabled={pending}
                    onClick={() => onUndo(dose.id)}
                    aria-label={`Undo dose at ${formatClock(dose.takenAt!, timezone)}`}
                  >
                    <UndoIcon size={14} /> Undo
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}
