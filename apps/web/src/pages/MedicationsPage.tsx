import { useState } from 'react';
import { Link } from 'react-router';
import { useMedications } from '../api/hooks';
import type { Medication } from '../api/types';
import { PlusIcon } from '../components/icons';
import {
  ColourDot,
  EmptyState,
  ErrorNotice,
  PageHeader,
  RefillBadge,
  Spinner,
} from '../components/ui';
import { FORM_LABELS, describeSchedule, quantity, refillSummary } from '../lib/format';

function MedicationCard({ m }: { m: Medication }) {
  const active = m.schedules.filter((s) => s.activeToday);
  return (
    <Link
      to={`/medications/${m.id}`}
      className={`card group block p-5 transition hover:border-brand-200 hover:shadow-md ${m.archivedAt ? 'opacity-70' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <ColourDot colour={m.colour} size={14} />
          <div className="min-w-0">
            <h2 className="truncate font-semibold text-slate-900 group-hover:text-brand-800">
              {m.name}
            </h2>
            <p className="text-sm text-slate-500">
              {[m.strength, FORM_LABELS[m.form]].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
        {m.archivedAt ? (
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
            Archived
          </span>
        ) : (
          m.forecast && <RefillBadge status={m.forecast.status} />
        )}
      </div>
      <ul className="mt-4 space-y-1 text-sm text-slate-700">
        {active.length === 0 && <li className="text-slate-400">No active schedule</li>}
        {active.map((s) => (
          <li key={s.id}>
            {describeSchedule(s)}
            <span className="text-slate-400"> · {quantity(s.doseAmount, m.unit)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-slate-100 pt-3 text-sm">
        <span className="font-medium text-slate-800">{quantity(m.stockQuantity, m.unit)} left</span>
        <span className="text-slate-500">{refillSummary(m.forecast)}</span>
      </div>
    </Link>
  );
}

export function MedicationsPage() {
  const [showArchived, setShowArchived] = useState(false);
  const { data, isLoading, error } = useMedications(showArchived);

  return (
    <div>
      <PageHeader
        title="Medications"
        subtitle="Medicines and supplements with their schedules and stock."
        actions={
          <Link to="/medications/new" className="btn-primary">
            <PlusIcon size={16} /> Add medication
          </Link>
        }
      />
      <label className="mb-4 flex items-center gap-2 text-sm text-slate-600">
        <input
          type="checkbox"
          className="size-4 accent-brand-700"
          checked={showArchived}
          onChange={(e) => setShowArchived(e.target.checked)}
        />
        Show archived
      </label>
      {isLoading ? (
        <Spinner />
      ) : error ? (
        <ErrorNotice error={error} />
      ) : data && data.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((m) => (
            <MedicationCard key={m.id} m={m} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="No medications yet"
          action={
            <Link to="/medications/new" className="btn-primary">
              <PlusIcon size={16} /> Add your first medication
            </Link>
          }
        >
          Add a medicine or supplement, how often you take it and how many you have. Doseday works
          out the rest.
        </EmptyState>
      )}
    </div>
  );
}
