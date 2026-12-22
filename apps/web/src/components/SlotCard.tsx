import type { Slot } from '../api/types';
import { formatClock, quantity } from '../lib/format';
import { CheckIcon, UndoIcon, XIcon } from './icons';
import { SlotBadge } from './ui';

export type SlotActionName = 'take' | 'skip' | 'undo';

/** One scheduled dose on the Today timeline with its Take / Skip / Undo controls. */
export function SlotCard({
  slot,
  timezone,
  onAction,
  pending = false,
}: {
  slot: Slot;
  timezone: string;
  onAction: (action: SlotActionName) => void;
  pending?: boolean;
}) {
  const logged = slot.log !== null;
  const done = slot.status === 'taken' || slot.status === 'taken_late';
  return (
    <article
      aria-label={`${slot.medicationName} at ${slot.time}`}
      className={`card flex items-stretch overflow-hidden ${done ? 'bg-emerald-50/40' : ''}`}
    >
      <div className="w-1.5 shrink-0" style={{ backgroundColor: slot.colour }} />
      <div className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-3 p-4">
        <div className="w-14 shrink-0 text-lg font-semibold text-slate-900 tabular-nums">
          {slot.time}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              className={`font-semibold ${done ? 'text-slate-500 line-through decoration-slate-300' : 'text-slate-900'}`}
            >
              {slot.medicationName}
            </h3>
            {slot.strength && <span className="text-sm text-slate-500">{slot.strength}</span>}
            <SlotBadge status={slot.status} />
          </div>
          <p className="mt-0.5 text-sm text-slate-600">
            {quantity(slot.amount, slot.unit)}
            {slot.instructions && <span className="text-slate-400"> · {slot.instructions}</span>}
          </p>
          {slot.log?.takenAt && (
            <p className="mt-0.5 text-xs text-slate-500">
              Taken at {formatClock(slot.log.takenAt, timezone)}
            </p>
          )}
          {slot.log?.note && (
            <p className="mt-0.5 text-xs text-slate-500 italic">“{slot.log.note}”</p>
          )}
        </div>
        {slot.canLog && (
          <div className="flex shrink-0 gap-2">
            {!logged && (
              <>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={pending}
                  onClick={() => onAction('take')}
                >
                  <CheckIcon size={16} /> Take
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={pending}
                  onClick={() => onAction('skip')}
                >
                  <XIcon size={16} /> Skip
                </button>
              </>
            )}
            {slot.log?.status === 'SKIPPED' && (
              <button
                type="button"
                className="btn-secondary"
                disabled={pending}
                onClick={() => onAction('take')}
              >
                <CheckIcon size={16} /> Take anyway
              </button>
            )}
            {logged && (
              <button
                type="button"
                className="btn-ghost"
                disabled={pending}
                onClick={() => onAction('undo')}
              >
                <UndoIcon size={16} /> Undo
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
