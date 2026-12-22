import type { ScheduleKind } from '../api/types';
import { WEEKDAY_NAMES } from '../lib/format';
import { PlusIcon, XIcon } from './icons';
import type { DraftErrors, ScheduleDraft } from './schedule-draft';
import { Field } from './ui';

const KINDS: Array<{ value: ScheduleKind; label: string }> = [
  { value: 'DAILY', label: 'Every day' },
  { value: 'WEEKLY', label: 'Some weekdays' },
  { value: 'INTERVAL', label: 'Every few days' },
  { value: 'AS_NEEDED', label: 'As needed' },
];

/** Controlled inputs for one schedule. `idPrefix` keeps ids unique when several forms share a page. */
export function ScheduleFields({
  value,
  onChange,
  errors = {},
  unit,
  idPrefix = 'schedule',
}: {
  value: ScheduleDraft;
  onChange: (next: ScheduleDraft) => void;
  errors?: DraftErrors;
  unit: string;
  idPrefix?: string;
}) {
  const set = <K extends keyof ScheduleDraft>(key: K, v: ScheduleDraft[K]) =>
    onChange({ ...value, [key]: v });
  const id = (name: string) => `${idPrefix}-${name}`;
  const timed = value.kind !== 'AS_NEEDED';

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="field-label">How often</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {KINDS.map((k) => (
            <label
              key={k.value}
              className={`cursor-pointer rounded-xl border px-3 py-2 text-center text-sm font-medium transition-colors ${
                value.kind === k.value
                  ? 'border-brand-600 bg-brand-50 text-brand-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name={id('kind')}
                value={k.value}
                checked={value.kind === k.value}
                onChange={() => set('kind', k.value)}
                className="sr-only"
              />
              {k.label}
            </label>
          ))}
        </div>
      </fieldset>

      {value.kind === 'WEEKLY' && (
        <fieldset>
          <legend className="field-label">On these days</legend>
          <div className="flex flex-wrap gap-2">
            {WEEKDAY_NAMES.map((name, i) => {
              const day = i + 1;
              const on = value.daysOfWeek.includes(day);
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    set(
                      'daysOfWeek',
                      on ? value.daysOfWeek.filter((d) => d !== day) : [...value.daysOfWeek, day],
                    )
                  }
                  className={`w-12 rounded-lg border py-1.5 text-sm font-medium ${on ? 'border-brand-600 bg-brand-700 text-white' : 'border-slate-200 bg-white text-slate-600'}`}
                >
                  {name}
                </button>
              );
            })}
          </div>
          {errors.daysOfWeek && <p className="mt-1 text-xs text-red-700">{errors.daysOfWeek}</p>}
        </fieldset>
      )}

      {value.kind === 'INTERVAL' && (
        <Field
          label="Repeat every (days)"
          htmlFor={id('interval')}
          error={errors.intervalDays}
          hint="Counted from the start date."
        >
          <input
            id={id('interval')}
            type="number"
            min={2}
            max={365}
            className="input max-w-32"
            value={value.intervalDays}
            onChange={(e) => set('intervalDays', e.target.value)}
          />
        </Field>
      )}

      {timed && (
        <fieldset>
          <legend className="field-label">At these times</legend>
          <div className="flex flex-wrap items-center gap-2">
            {value.times.map((time, i) => (
              <span key={i} className="inline-flex items-center gap-1">
                <input
                  type="time"
                  aria-label={`Dose time ${i + 1}`}
                  className="input w-32"
                  value={time}
                  onChange={(e) =>
                    set(
                      'times',
                      value.times.map((t, j) => (j === i ? e.target.value : t)),
                    )
                  }
                />
                {value.times.length > 1 && (
                  <button
                    type="button"
                    className="btn-ghost px-2"
                    aria-label={`Remove time ${i + 1}`}
                    onClick={() =>
                      set(
                        'times',
                        value.times.filter((_, j) => j !== i),
                      )
                    }
                  >
                    <XIcon size={16} />
                  </button>
                )}
              </span>
            ))}
            {value.times.length < 12 && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => set('times', [...value.times, '12:00'])}
              >
                <PlusIcon size={16} /> Add time
              </button>
            )}
          </div>
          {errors.times && <p className="mt-1 text-xs text-red-700">{errors.times}</p>}
        </fieldset>
      )}

      {value.kind === 'AS_NEEDED' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Most doses in 24 hours" htmlFor={id('max')} error={errors.maxPerDay}>
            <input
              id={id('max')}
              type="number"
              min={1}
              max={24}
              className="input"
              value={value.maxPerDay}
              onChange={(e) => set('maxPerDay', e.target.value)}
            />
          </Field>
          <Field
            label="Hours between doses"
            htmlFor={id('gap')}
            error={errors.minHoursBetween}
            hint="0 for no minimum gap."
          >
            <input
              id={id('gap')}
              type="number"
              min={0}
              max={72}
              step={0.5}
              className="input"
              value={value.minHoursBetween}
              onChange={(e) => set('minHoursBetween', e.target.value)}
            />
          </Field>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={`Amount per dose (${unit})`} htmlFor={id('dose')} error={errors.doseAmount}>
          <input
            id={id('dose')}
            type="number"
            min={0.01}
            step={0.25}
            className="input"
            value={value.doseAmount}
            onChange={(e) => set('doseAmount', e.target.value)}
          />
        </Field>
        <Field label="Start date" htmlFor={id('start')} hint="Defaults to today.">
          <input
            id={id('start')}
            type="date"
            className="input"
            value={value.startDate}
            onChange={(e) => set('startDate', e.target.value)}
          />
        </Field>
        <Field
          label="End date"
          htmlFor={id('end')}
          error={errors.endDate}
          hint="Leave empty if ongoing."
        >
          <input
            id={id('end')}
            type="date"
            className="input"
            value={value.endDate}
            onChange={(e) => set('endDate', e.target.value)}
          />
        </Field>
      </div>

      <Field label="Instructions" htmlFor={id('instructions')} hint="e.g. With food, or At bedtime">
        <input
          id={id('instructions')}
          className="input"
          maxLength={200}
          value={value.instructions}
          onChange={(e) => set('instructions', e.target.value)}
        />
      </Field>
    </div>
  );
}
