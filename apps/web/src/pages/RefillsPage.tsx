import { Link } from 'react-router';
import { useForecast } from '../api/hooks';
import {
  ColourDot,
  EmptyState,
  ErrorNotice,
  PageHeader,
  RefillBadge,
  Spinner,
} from '../components/ui';
import { formatDate, quantity } from '../lib/format';

export function RefillsPage() {
  const { data, isLoading, error } = useForecast();
  return (
    <div>
      <PageHeader
        title="Refills"
        subtitle="When each medication runs out at your current schedule, most urgent first."
      />
      {isLoading ? (
        <Spinner />
      ) : error ? (
        <ErrorNotice error={error} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="Nothing to forecast">
          Add medications with their stock to see when to reorder.
        </EmptyState>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Medication
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Status
                </th>
                <th scope="col" className="hidden px-4 py-3 font-medium sm:table-cell">
                  In stock
                </th>
                <th scope="col" className="hidden px-4 py-3 font-medium md:table-cell">
                  Daily use
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Refill by
                </th>
                <th scope="col" className="hidden px-4 py-3 font-medium sm:table-cell">
                  Runs out
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((row) => (
                <tr key={row.medicationId} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <Link
                      to={`/medications/${row.medicationId}`}
                      className="flex items-center gap-2 font-medium text-slate-900 hover:text-brand-800"
                    >
                      <ColourDot colour={row.colour} /> {row.name}
                    </Link>
                    {row.strength && (
                      <span className="ml-5 text-xs text-slate-500">{row.strength}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <RefillBadge status={row.forecast.status} />
                  </td>
                  <td className="hidden px-4 py-3 sm:table-cell">
                    {quantity(row.forecast.stock, row.unit)}
                  </td>
                  <td className="hidden px-4 py-3 text-slate-600 md:table-cell">
                    {row.forecast.dailyUse ? quantity(row.forecast.dailyUse, row.unit) : '—'}
                  </td>
                  <td className="px-4 py-3 font-medium">
                    {row.forecast.refillBy ? formatDate(row.forecast.refillBy) : '—'}
                  </td>
                  <td className="hidden px-4 py-3 text-slate-600 sm:table-cell">
                    {row.forecast.runsOutOn
                      ? `${formatDate(row.forecast.runsOutOn)} (${row.forecast.daysLeft} d)`
                      : row.forecast.status === 'ok'
                        ? '> 1 year'
                        : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-4 text-xs text-slate-500">
        Forecasts count today’s remaining doses, every planned dose after that and your average
        as-needed use over the last 14 days. “Refill by” leaves the lead time set on each
        medication.
      </p>
    </div>
  );
}
