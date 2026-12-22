import { Link, useSearchParams } from 'react-router';
import { useDeleteDose, useLogAsNeeded, useSlotAction, useToday } from '../api/hooks';
import type { Slot } from '../api/types';
import { AsNeededCard } from '../components/AsNeededCard';
import { AlertIcon, ChevronLeft, ChevronRight, PlusIcon } from '../components/icons';
import { SlotCard } from '../components/SlotCard';
import { EmptyState, ErrorNotice, ProgressRing, Spinner } from '../components/ui';
import { type PartOfDay, addDays, formatDate, partOfDay, refillSummary } from '../lib/format';

const PARTS: PartOfDay[] = ['Morning', 'Afternoon', 'Evening', 'Night'];

export function TodayPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('date') ?? undefined;
  const { data, isLoading, error } = useToday(requested);
  const slotAction = useSlotAction();
  const logAsNeeded = useLogAsNeeded();
  const deleteDose = useDeleteDose();

  if (isLoading) return <Spinner />;
  if (error || !data) return <ErrorNotice error={error ?? new Error('Could not load today')} />;

  const isToday = data.date === data.today;
  const goTo = (date: string) => setParams(date === data.today ? {} : { date });
  const grouped = PARTS.map((part) => ({
    part,
    slots: data.slots.filter((s) => partOfDay(s.time) === part),
  })).filter((g) => g.slots.length);
  const nothing = data.slots.length === 0 && data.asNeeded.length === 0;
  const mutationError = slotAction.error ?? logAsNeeded.error ?? deleteDose.error;
  const pending = slotAction.isPending || logAsNeeded.isPending || deleteDose.isPending;
  const left = data.summary.due + data.summary.upcoming;

  const act = (slot: Slot, action: 'take' | 'skip' | 'undo') =>
    slotAction.mutate({ scheduleId: slot.scheduleId, scheduledFor: slot.scheduledFor, action });

  return (
    <div className="space-y-6">
      <section className="card flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-5">
          <ProgressRing value={data.summary.taken} total={data.summary.total} />
          <div>
            <p className="text-sm font-medium text-brand-700">
              {isToday ? 'Today' : data.date < data.today ? 'Looking back' : 'Looking ahead'}
            </p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {formatDate(data.date, { weekday: 'long', day: 'numeric', month: 'long' })}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {data.summary.total === 0
                ? 'No scheduled doses.'
                : left === 0
                  ? data.summary.missed === 0 && data.summary.skipped === 0
                    ? 'All done. Nicely kept.'
                    : `${data.summary.missed} missed · ${data.summary.skipped} skipped`
                  : `${left} still to take${data.summary.missed ? ` · ${data.summary.missed} missed` : ''}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-center">
          <button
            type="button"
            className="btn-secondary px-2.5"
            aria-label="Previous day"
            onClick={() => goTo(addDays(data.date, -1))}
          >
            <ChevronLeft size={18} />
          </button>
          {!isToday && (
            <button type="button" className="btn-secondary" onClick={() => goTo(data.today)}>
              Today
            </button>
          )}
          <button
            type="button"
            className="btn-secondary px-2.5"
            aria-label="Next day"
            onClick={() => goTo(addDays(data.date, 1))}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </section>

      {data.refillAlerts.length > 0 && (
        <section
          aria-label="Refill alerts"
          className="rounded-2xl border border-amber-200 bg-amber-50 p-4"
        >
          <h2 className="flex items-center gap-2 font-semibold text-amber-900">
            <AlertIcon size={18} /> Running low
          </h2>
          <ul className="mt-2 space-y-1 text-sm text-amber-900">
            {data.refillAlerts.map((a) => (
              <li key={a.medicationId}>
                <Link
                  to={`/medications/${a.medicationId}`}
                  className="font-semibold underline-offset-2 hover:underline"
                >
                  {a.medicationName}
                </Link>{' '}
                · {refillSummary(a.forecast)}
              </li>
            ))}
          </ul>
        </section>
      )}

      <ErrorNotice error={mutationError} />

      {nothing ? (
        <EmptyState
          title="Nothing scheduled"
          action={
            <Link to="/medications/new" className="btn-primary">
              <PlusIcon size={16} /> Add a medication
            </Link>
          }
        >
          Add your medications and supplements with their schedules, and each day’s doses will
          appear here.
        </EmptyState>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-6">
            {grouped.map(({ part, slots }) => (
              <section key={part} aria-labelledby={`part-${part}`}>
                <h2
                  id={`part-${part}`}
                  className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase"
                >
                  {part}
                </h2>
                <div className="space-y-2">
                  {slots.map((slot) => (
                    <SlotCard
                      key={`${slot.scheduleId}-${slot.scheduledFor}`}
                      slot={slot}
                      timezone={data.timezone}
                      pending={pending}
                      onAction={(action) => act(slot, action)}
                    />
                  ))}
                </div>
              </section>
            ))}
            {data.slots.length === 0 && (
              <p className="text-sm text-slate-500">No scheduled doses on this day.</p>
            )}
          </div>
          {data.asNeeded.length > 0 && (
            <aside aria-labelledby="as-needed" className="space-y-2">
              <h2
                id="as-needed"
                className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase"
              >
                As needed
              </h2>
              {data.asNeeded.map((item) => (
                <AsNeededCard
                  key={item.scheduleId}
                  item={item}
                  timezone={data.timezone}
                  today={data.today}
                  isToday={isToday}
                  pending={pending}
                  onLog={() => logAsNeeded.mutate({ scheduleId: item.scheduleId })}
                  onUndo={(id) => deleteDose.mutate(id)}
                />
              ))}
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
