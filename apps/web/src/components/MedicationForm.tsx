import { type FormEvent, useState } from 'react';
import { ApiError } from '../api/client';
import type { Medication, MedicationForm as Form, MedicationInput } from '../api/types';
import { COLOURS, DEFAULT_UNIT, FORM_LABELS } from '../lib/format';
import { ScheduleFields } from './ScheduleFields';
import { type DraftErrors, type ScheduleDraft, draftToInput, emptyDraft } from './schedule-draft';
import { ErrorNotice, Field } from './ui';

interface Props {
  initial?: Medication;
  withSchedule?: boolean;
  submitLabel: string;
  pending?: boolean;
  error?: unknown;
  onSubmit: (input: MedicationInput) => void;
  onCancel?: () => void;
}

export function MedicationForm({
  initial,
  withSchedule = false,
  submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
}: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [strength, setStrength] = useState(initial?.strength ?? '');
  const [form, setForm] = useState<Form>(initial?.form ?? 'TABLET');
  const [unit, setUnit] = useState(initial?.unit ?? 'tablet');
  const [stock, setStock] = useState(String(initial?.stockQuantity ?? ''));
  const [lead, setLead] = useState(String(initial?.refillLeadDays ?? 7));
  const [colour, setColour] = useState(initial?.colour ?? COLOURS[0]!);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [addSchedule, setAddSchedule] = useState(withSchedule);
  const [draft, setDraft] = useState<ScheduleDraft>(emptyDraft());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [scheduleErrors, setScheduleErrors] = useState<DraftErrors>({});

  const serverErrors = error instanceof ApiError ? error.fieldErrors : {};
  const fieldError = (key: string) => errors[key] ?? serverErrors[key];

  function changeForm(next: Form) {
    // Follow the form's usual unit unless the user typed their own.
    if (unit === DEFAULT_UNIT[form]) setUnit(DEFAULT_UNIT[next]);
    setForm(next);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = 'Give the medication a name.';
    if (!unit.trim()) next.unit = 'What do you count? e.g. tablet, ml, puff';
    const stockNumber = stock === '' ? 0 : Number(stock);
    if (!Number.isFinite(stockNumber) || stockNumber < 0)
      next.stockQuantity = 'Stock cannot be negative.';
    const leadNumber = Number(lead);
    if (!Number.isInteger(leadNumber) || leadNumber < 0 || leadNumber > 90)
      next.refillLeadDays = 'Between 0 and 90 days.';

    let schedule;
    if (addSchedule) {
      const result = draftToInput(draft);
      setScheduleErrors(result.errors);
      if (!result.input) next.schedule = 'Check the schedule below.';
      schedule = result.input;
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    onSubmit({
      name: name.trim(),
      strength: strength.trim() || null,
      form,
      unit: unit.trim(),
      stockQuantity: stockNumber,
      refillLeadDays: leadNumber,
      colour,
      notes: notes.trim() || null,
      ...(schedule ? { schedule } : {}),
    });
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <section className="card space-y-4 p-5">
        <h2 className="text-lg font-semibold">Details</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="med-name" error={fieldError('name')}>
            <input
              id="med-name"
              className="input"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus={!initial}
            />
          </Field>
          <Field label="Strength" htmlFor="med-strength" hint="Optional, e.g. 500 mg">
            <input
              id="med-strength"
              className="input"
              maxLength={40}
              value={strength}
              onChange={(e) => setStrength(e.target.value)}
            />
          </Field>
          <Field label="Form" htmlFor="med-form">
            <select
              id="med-form"
              className="input"
              value={form}
              onChange={(e) => changeForm(e.target.value as Form)}
            >
              {Object.entries(FORM_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Counted in"
            htmlFor="med-unit"
            error={fieldError('unit')}
            hint="What one unit of stock is called"
          >
            <input
              id="med-unit"
              className="input"
              maxLength={20}
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
            />
          </Field>
          <Field
            label={`Stock on hand (${unit || 'units'})`}
            htmlFor="med-stock"
            error={fieldError('stockQuantity')}
          >
            <input
              id="med-stock"
              type="number"
              min={0}
              step={0.5}
              className="input"
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              placeholder="0"
            />
          </Field>
          <Field
            label="Reorder this many days before running out"
            htmlFor="med-lead"
            error={fieldError('refillLeadDays')}
          >
            <input
              id="med-lead"
              type="number"
              min={0}
              max={90}
              className="input"
              value={lead}
              onChange={(e) => setLead(e.target.value)}
            />
          </Field>
        </div>
        <fieldset>
          <legend className="field-label">Colour</legend>
          <div className="flex flex-wrap gap-2">
            {COLOURS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Colour ${c}`}
                aria-pressed={colour === c}
                onClick={() => setColour(c)}
                className={`size-8 rounded-full ring-offset-2 ${colour === c ? 'ring-2 ring-slate-900' : ''}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </fieldset>
        <Field
          label="Notes"
          htmlFor="med-notes"
          hint="Prescriber, pharmacy, side effects to watch…"
        >
          <textarea
            id="med-notes"
            rows={3}
            className="input"
            maxLength={1000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </section>

      {withSchedule && (
        <section className="card space-y-4 p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Schedule</h2>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={addSchedule}
                onChange={(e) => setAddSchedule(e.target.checked)}
                className="size-4 accent-brand-700"
              />
              Add a schedule now
            </label>
          </div>
          {addSchedule ? (
            <ScheduleFields
              value={draft}
              onChange={setDraft}
              errors={scheduleErrors}
              unit={unit || 'units'}
            />
          ) : (
            <p className="text-sm text-slate-500">
              You can add schedules later from the medication page.
            </p>
          )}
        </section>
      )}

      <ErrorNotice error={error} />
      <div className="flex gap-2">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? 'Saving…' : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
