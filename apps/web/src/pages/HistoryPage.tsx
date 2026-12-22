import { useState } from 'react';
import { useAdherence, useDoseHistory, useMe } from '../api/hooks';
import type { Adherence, DayStatus } from '../api/types';
import { FlameIcon } from '../components/icons';
import { ColourDot, EmptyState, ErrorNotice, PageHeader, Spinner } from '../components/ui';
import { formatClock, formatDate, percent, quantity } from '../lib/format';

const RANGES = [7, 30, 90] as const;

const DAY_COLOURS: Record<DayStatus, string> = {
  complete: 'bg-emerald-500',
  partial: 'bg-amber-400',
  missed: 'bg-red-400',
  pending: 'bg-sky-300',
  none: 'bg-slate-100',
};

const DAY_LABELS: Record<DayStatus, string> = {
  complete: 'All taken',
  partial: 'Some taken',
  missed: 'None taken',
  pending: 'In progress',
  none: 'Nothing due',
};

function Tile({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="card p-4">
      <p className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-slate-500 uppercase">
        {icon}
        {label}
      </p>
      <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

/** Calendar of days, Monday-first, coloured by how the day went. */
export function DayGrid({ daily }: { daily: Adherence['daily'] }) {
  const first = daily[0];
  if (!first) return null;
  const [y, m, d] = first.date.split('-').map(Number);
  const offset = (new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay() + 6) % 7;
  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium text-slate-400">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => (
          <span key={i}>{l}</span>
        ))}
      </div>
      <ol className="mt-1.5 grid grid-cols-7 gap-1.5" aria-label="Adherence by day">
        {Array.from({ length: offset }, (_, i) => (
          <li key={`pad-${i}`} aria-hidden="true" />
        ))}
        {daily.map((day) => (
          <li
            key={day.date}
            title={`${formatDate(day.date)}: ${DAY_LABELS[day.status]}${day.due ? ` (${day.taken}/${day.due})` : ''}`}
            aria-label={`${formatDate(day.date)}: ${DAY_LABELS[day.status]}`}
            className={`flex aspect-square items-center justify-center rounded-md text-[11px] font-medium ${DAY_COLOURS[day.status]} ${day.status === 'none' ? 'text-slate-400' : 'text-white'}`}
          >
            {Number(day.date.slice(8))}
          </li>
        ))}
      </ol>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
        {(Object.keys(DAY_LABELS) as DayStatus[]).map((s) => (
          <li key={s} className="flex items-center gap-1.5">
            <span className={`size-3 rounded ${DAY_COLOURS[s]}`} /> {DAY_LABELS[s]}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HistoryPage() {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const [showAll, setShowAll] = useState(false);
  const { data: me } = useMe();
  const { data, isLoading, error } = useAdherence(days);
  const history = useDoseHistory(data?.from, data?.to);
  const zone = me?.timezone ?? 'UTC';

  return (
    <div>
      <PageHeader
        title="History"
        subtitle="How closely you’ve kept to your schedules."
        actions={
          <div
            role="group"
            aria-label="Range"
            className="inline-flex rounded-xl border border-slate-200 bg-white p-1"
          >
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={days === r}
                onClick={() => setDays(r)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${days === r ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
              >
                {r} days
              </button>
            ))}
          </div>
        }
      />
      {isLoading ? (
        <Spinner />
      ) : error || !data ? (
        <ErrorNotice error={error} />
      ) : data.totals.due === 0 && data.totals.pending === 0 ? (
        <EmptyState title="No history yet">
          Once doses are due, your adherence and streaks show up here.
        </EmptyState>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile
              label="Adherence"
              value={percent(data.totals.rate)}
              hint={`${data.totals.taken} of ${data.totals.due} doses taken`}
            />
            <Tile
              label="On time"
              value={data.totals.due ? percent(data.totals.onTime / data.totals.due) : '—'}
              hint={`Within ${me?.graceMinutes ?? 60} min of the time`}
            />
            <Tile
              label="Current streak"
              value={`${data.currentStreak} ${data.currentStreak === 1 ? 'day' : 'days'}`}
              hint="Days with every dose taken"
              icon={<FlameIcon size={14} className="text-orange-500" />}
            />
            <Tile
              label="Best streak"
              value={`${data.longestStreak} ${data.longestStreak === 1 ? 'day' : 'days'}`}
              hint="In the last 180 days"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card p-5" aria-labelledby="calendar-heading">
              <h2 id="calendar-heading" className="mb-4 text-lg font-semibold">
                Day by day
              </h2>
              <DayGrid daily={data.daily} />
            </section>
            <section className="card p-5" aria-labelledby="per-med-heading">
              <h2 id="per-med-heading" className="mb-4 text-lg font-semibold">
                By medication
              </h2>
              <ul className="space-y-4">
                {data.medications.map((m) => (
                  <li key={m.medicationId}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 font-medium">
                        <ColourDot colour={m.colour} /> {m.name}
                      </span>
                      <span className="text-slate-600">
                        {percent(m.rate)}{' '}
                        <span className="text-slate-400">
                          · {m.missed} missed · {m.skipped} skipped
                        </span>
                      </span>
                    </div>
                    <div
                      className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100"
                      role="img"
                      aria-label={`${m.name} ${percent(m.rate)}`}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.round((m.rate ?? 0) * 100)}%`,
                          backgroundColor: m.colour,
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="card p-5" aria-labelledby="log-heading">
            <h2 id="log-heading" className="mb-3 text-lg font-semibold">
              Dose log
            </h2>
            {history.isLoading ? (
              <Spinner />
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {(history.data ?? []).slice(0, showAll ? 100 : 15).map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="flex items-center gap-2">
                      <ColourDot colour={d.colour} />
                      <span className="font-medium">{d.medicationName}</span>
                      <span className="text-slate-500">{quantity(d.amount, d.unit)}</span>
                      {d.asNeeded && (
                        <span className="rounded bg-sky-50 px-1.5 text-xs text-sky-700">
                          as needed
                        </span>
                      )}
                    </span>
                    <span className="text-slate-500">
                      {d.status === 'SKIPPED' ? (
                        <span className="text-slate-600">Skipped</span>
                      ) : (
                        <span className="text-emerald-700">
                          Taken {formatClock(d.takenAt!, zone)}
                        </span>
                      )}
                      {' · '}
                      {d.scheduledFor
                        ? `${formatDate(new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date(d.scheduledFor)))} ${formatClock(d.scheduledFor, zone)} dose`
                        : formatDate(
                            new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(
                              new Date(d.takenAt!),
                            ),
                          )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {(history.data?.length ?? 0) > 15 && (
              <button
                type="button"
                className="btn-ghost mt-2"
                onClick={() => setShowAll((v) => !v)}
              >
                {showAll ? 'Show fewer' : `Show more (${Math.min(history.data!.length, 100)})`}
              </button>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
