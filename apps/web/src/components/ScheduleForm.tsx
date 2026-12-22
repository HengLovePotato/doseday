import { type FormEvent, useState } from 'react';
import type { Schedule, ScheduleInput } from '../api/types';
import { ScheduleFields } from './ScheduleFields';
import { type DraftErrors, draftFrom, draftToInput, emptyDraft } from './schedule-draft';
import { ErrorNotice } from './ui';

/** Add or edit one schedule. Editing a schedule with history replaces it from tomorrow. */
export function ScheduleForm({
  schedule,
  unit,
  tomorrow,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  schedule?: Schedule;
  unit: string;
  tomorrow: string;
  pending?: boolean;
  error?: unknown;
  onSubmit: (input: ScheduleInput) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(() => {
    if (!schedule) return emptyDraft();
    const d = draftFrom(schedule);
    return schedule.hasHistory ? { ...d, startDate: tomorrow } : d;
  });
  const [errors, setErrors] = useState<DraftErrors>({});

  function submit(e: FormEvent) {
    e.preventDefault();
    const result = draftToInput(draft);
    setErrors(result.errors);
    if (result.input) onSubmit(result.input);
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="space-y-4 rounded-2xl border border-brand-200 bg-brand-50/40 p-4"
    >
      {schedule?.hasHistory && (
        <p className="rounded-xl bg-white px-3 py-2 text-sm text-slate-600">
          Doses are already logged on this schedule, so saving keeps today as it is and starts the
          new timing from <strong>tomorrow</strong>.
        </p>
      )}
      <ScheduleFields
        value={draft}
        onChange={setDraft}
        errors={errors}
        unit={unit}
        idPrefix={schedule ? `edit-${schedule.id}` : 'new-schedule'}
      />
      <ErrorNotice error={error} />
      <div className="flex gap-2">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? 'Saving…' : schedule ? 'Save schedule' : 'Add schedule'}
        </button>
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
