import { type FormEvent, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  useAddRefill,
  useDeleteRefill,
  useMe,
  useMedication,
  useMedicationAction,
  useSaveSchedule,
  useScheduleAction,
  useUpdateMedication,
} from '../api/hooks';
import type { MedicationDetail, Schedule } from '../api/types';
import { PlusIcon } from '../components/icons';
import { ScheduleForm } from '../components/ScheduleForm';
import {
  ColourDot,
  ConfirmButton,
  ErrorNotice,
  Field,
  RefillBadge,
  Spinner,
} from '../components/ui';
import {
  FORM_LABELS,
  addDays,
  describeSchedule,
  formatDate,
  percent,
  quantity,
  refillSummary,
  todayIn,
} from '../lib/format';

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</p>
      <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function ScheduleRow({
  schedule,
  medication,
  today,
}: {
  schedule: Schedule;
  medication: MedicationDetail;
  today: string;
}) {
  const [editing, setEditing] = useState(false);
  const save = useSaveSchedule(medication.id);
  const action = useScheduleAction();
  const ended = schedule.endDate !== null && schedule.endDate < today;
  const future = schedule.startDate > today;

  if (editing) {
    return (
      <li>
        <ScheduleForm
          schedule={schedule}
          unit={medication.unit}
          tomorrow={addDays(today, 1)}
          pending={save.isPending}
          error={save.error}
          onCancel={() => setEditing(false)}
          onSubmit={(input) =>
            save.mutate({ schedule, input }, { onSuccess: () => setEditing(false) })
          }
        />
      </li>
    );
  }
  return (
    <li
      className={`rounded-xl border border-slate-200 p-4 ${ended ? 'bg-slate-50 text-slate-500' : 'bg-white'}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-medium text-slate-900">{describeSchedule(schedule)}</p>
          <p className="text-sm text-slate-500">
            {quantity(schedule.doseAmount, medication.unit)} per dose
            {schedule.instructions && ` · ${schedule.instructions}`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {future ? 'Starts' : 'Since'}{' '}
            {formatDate(schedule.startDate, { day: 'numeric', month: 'short', year: 'numeric' })}
            {schedule.endDate &&
              ` · ${ended ? 'ended' : 'until'} ${formatDate(schedule.endDate, { day: 'numeric', month: 'short', year: 'numeric' })}`}
          </p>
        </div>
        {!ended && !medication.archivedAt && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={() => setEditing(true)}>
              Edit
            </button>
            {schedule.hasHistory ? (
              (schedule.endDate === null || schedule.endDate > today) && (
                <ConfirmButton
                  label="End today"
                  prompt="Stop after today?"
                  confirmLabel="End"
                  className="btn-secondary"
                  pending={action.isPending}
                  onConfirm={() => action.mutate({ id: schedule.id, action: 'end' })}
                />
              )
            ) : (
              <ConfirmButton
                label="Delete"
                prompt="Delete this schedule?"
                confirmLabel="Delete"
                pending={action.isPending}
                onConfirm={() => action.mutate({ id: schedule.id, action: 'delete' })}
              />
            )}
          </div>
        )}
      </div>
      <ErrorNotice error={action.error} className="mt-3" />
    </li>
  );
}

function RefillPanel({ medication, today }: { medication: MedicationDetail; today: string }) {
  const add = useAddRefill(medication.id);
  const remove = useDeleteRefill();
  const correct = useUpdateMedication(medication.id);
  const [quantityText, setQuantity] = useState('');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [count, setCount] = useState('');

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = Number(quantityText);
    if (!q || q <= 0) return;
    add.mutate(
      { quantity: q, refilledOn: date, ...(note.trim() ? { note: note.trim() } : {}) },
      {
        onSuccess: () => {
          setQuantity('');
          setNote('');
        },
      },
    );
  }

  return (
    <section className="card space-y-4 p-5" aria-labelledby="refills-heading">
      <h2 id="refills-heading" className="text-lg font-semibold">
        Stock &amp; refills
      </h2>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_1fr_2fr_auto] sm:items-end">
        <Field label={`Quantity (${medication.unit})`} htmlFor="refill-qty">
          <input
            id="refill-qty"
            type="number"
            min={0.01}
            step="any"
            className="input"
            value={quantityText}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </Field>
        <Field label="Date" htmlFor="refill-date">
          <input
            id="refill-date"
            type="date"
            max={today}
            className="input"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
        <Field label="Note" htmlFor="refill-note">
          <input
            id="refill-note"
            className="input"
            maxLength={200}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Pharmacy, prescription…"
          />
        </Field>
        <button type="submit" className="btn-primary" disabled={add.isPending || !quantityText}>
          <PlusIcon size={16} /> Log refill
        </button>
      </form>
      <ErrorNotice error={add.error ?? remove.error ?? correct.error} />
      {medication.refills.length > 0 ? (
        <ul className="divide-y divide-slate-100 text-sm">
          {medication.refills.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-2">
              <span>
                <span className="font-medium">+{quantity(r.quantity, medication.unit)}</span>
                <span className="text-slate-500">
                  {' '}
                  · {formatDate(r.refilledOn, { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
                {r.note && <span className="text-slate-500"> · {r.note}</span>}
              </span>
              <ConfirmButton
                label="Remove"
                prompt="Remove and take back out of stock?"
                confirmLabel="Remove"
                className="btn-ghost px-2 py-1 text-xs"
                onConfirm={() => remove.mutate(r.id)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">No refills logged yet.</p>
      )}
      <form
        className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          const n = Number(count);
          if (count !== '' && n >= 0)
            correct.mutate({ stockQuantity: n }, { onSuccess: () => setCount('') });
        }}
      >
        <Field label="Counted what’s left? Correct the stock" htmlFor="stock-count">
          <input
            id="stock-count"
            type="number"
            min={0}
            step="any"
            className="input w-40"
            value={count}
            onChange={(e) => setCount(e.target.value)}
            placeholder={String(medication.stockQuantity)}
          />
        </Field>
        <button
          type="submit"
          className="btn-secondary"
          disabled={correct.isPending || count === ''}
        >
          Set stock
        </button>
      </form>
    </section>
  );
}

export function MedicationDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: me } = useMe();
  const { data: m, isLoading, error } = useMedication(id);
  const save = useSaveSchedule(id);
  const action = useMedicationAction(id);
  const [adding, setAdding] = useState(false);

  if (isLoading) return <Spinner />;
  if (error || !m) return <ErrorNotice error={error ?? new Error('Medication not found')} />;

  const today = todayIn(me?.timezone);
  const f = m.forecast;

  return (
    <div className="space-y-6">
      <div>
        <Link to="/medications" className="text-sm text-slate-500 hover:text-slate-700">
          ← Medications
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <ColourDot colour={m.colour} size={18} />
            <div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{m.name}</h1>
              <p className="text-sm text-slate-500">
                {[m.strength, FORM_LABELS[m.form], `counted in ${m.unit}s`]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            {m.archivedAt && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                Archived
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to={`/medications/${m.id}/edit`} className="btn-secondary">
              Edit details
            </Link>
            {m.archivedAt ? (
              <button
                type="button"
                className="btn-secondary"
                disabled={action.isPending}
                onClick={() => action.mutate('restore')}
              >
                Restore
              </button>
            ) : (
              <ConfirmButton
                label="Archive"
                prompt="Hide from Today and refills?"
                confirmLabel="Archive"
                className="btn-secondary"
                pending={action.isPending}
                onConfirm={() => action.mutate('archive')}
              />
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat
          label="In stock"
          value={quantity(m.stockQuantity, m.unit)}
          hint={f && f.dailyUse > 0 ? `About ${quantity(f.dailyUse, m.unit)} a day` : undefined}
        />
        <div className="card p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Refill</p>
            {f && <RefillBadge status={f.status} />}
          </div>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {f?.refillBy ? formatDate(f.refillBy) : '—'}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">{refillSummary(f)}</p>
        </div>
        <Stat
          label="Adherence, 30 days"
          value={percent(m.adherence30.rate)}
          hint={
            m.adherence30.due
              ? `${m.adherence30.taken} of ${m.adherence30.due} doses · ${m.adherence30.missed} missed · ${m.adherence30.skipped} skipped`
              : 'No doses due yet'
          }
        />
      </div>

      <section className="card space-y-4 p-5" aria-labelledby="schedules-heading">
        <div className="flex items-center justify-between gap-3">
          <h2 id="schedules-heading" className="text-lg font-semibold">
            Schedules
          </h2>
          {!adding && !m.archivedAt && (
            <button type="button" className="btn-secondary" onClick={() => setAdding(true)}>
              <PlusIcon size={16} /> Add schedule
            </button>
          )}
        </div>
        {adding && (
          <ScheduleForm
            unit={m.unit}
            tomorrow={addDays(today, 1)}
            pending={save.isPending}
            error={save.error}
            onCancel={() => setAdding(false)}
            onSubmit={(input) => save.mutate({ input }, { onSuccess: () => setAdding(false) })}
          />
        )}
        {m.schedules.length === 0 && !adding && (
          <p className="text-sm text-slate-500">No schedules yet. Add one to see doses on Today.</p>
        )}
        <ul className="space-y-2">
          {m.schedules.map((s) => (
            <ScheduleRow key={s.id} schedule={s} medication={m} today={today} />
          ))}
        </ul>
      </section>

      <RefillPanel medication={m} today={today} />

      {m.notes && (
        <section className="card p-5">
          <h2 className="text-lg font-semibold">Notes</h2>
          <p className="mt-2 text-sm whitespace-pre-line text-slate-700">{m.notes}</p>
        </section>
      )}

      <section className="rounded-2xl border border-red-200 p-5">
        <h2 className="font-semibold text-red-800">Delete medication</h2>
        <p className="mt-1 text-sm text-slate-600">
          Removes its schedules, dose history and refills for good. Archive it instead to keep the
          history.
        </p>
        <div className="mt-3">
          <ConfirmButton
            label="Delete permanently"
            prompt={`Delete ${m.name} and its history?`}
            confirmLabel="Delete"
            pending={action.isPending}
            onConfirm={() => action.mutate('delete', { onSuccess: () => navigate('/medications') })}
          />
        </div>
        <ErrorNotice error={action.error} className="mt-3" />
      </section>
    </div>
  );
}
