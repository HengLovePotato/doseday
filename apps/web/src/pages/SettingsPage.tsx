import { type FormEvent, useMemo, useState } from 'react';
import { useMe, useUpdateProfile } from '../api/hooks';
import type { User } from '../api/types';
import { ErrorNotice, Field, PageHeader, Spinner } from '../components/ui';
import { timezones } from '../lib/format';

function SettingsForm({ user }: { user: User }) {
  const update = useUpdateProfile();
  const zones = useMemo(() => timezones(), []);
  const [displayName, setDisplayName] = useState(user.displayName);
  const [timezone, setTimezone] = useState(user.timezone);
  const [grace, setGrace] = useState(String(user.graceMinutes));
  const [saved, setSaved] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    update.mutate(
      { displayName: displayName.trim(), timezone, graceMinutes: Number(grace) },
      { onSuccess: () => setSaved(true) },
    );
  }

  return (
    <form onSubmit={submit} className="card max-w-xl space-y-4 p-5">
      <Field label="Name" htmlFor="settings-name">
        <input
          id="settings-name"
          className="input"
          maxLength={60}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
        />
      </Field>
      <Field label="Email" htmlFor="settings-email" hint="Used to sign in.">
        <input id="settings-email" className="input bg-slate-50" value={user.email} readOnly />
      </Field>
      <Field
        label="Time zone"
        htmlFor="settings-tz"
        hint="Dose times are wall-clock times in this zone. Change it when you travel."
      >
        <select
          id="settings-tz"
          className="input"
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
        >
          {(zones.includes(timezone) ? zones : [timezone, ...zones]).map((z) => (
            <option key={z}>{z}</option>
          ))}
        </select>
      </Field>
      <Field
        label="On-time window (minutes)"
        htmlFor="settings-grace"
        hint="A dose taken within this many minutes after its time counts as on time; after it, an unlogged dose counts as missed."
      >
        <input
          id="settings-grace"
          type="number"
          min={0}
          max={720}
          step={15}
          className="input w-32"
          value={grace}
          onChange={(e) => setGrace(e.target.value)}
        />
      </Field>
      <ErrorNotice error={update.error} />
      {saved && (
        <p role="status" className="text-sm text-emerald-700">
          Settings saved.
        </p>
      )}
      <button type="submit" className="btn-primary" disabled={update.isPending}>
        {update.isPending ? 'Saving…' : 'Save settings'}
      </button>
    </form>
  );
}

export function SettingsPage() {
  const { data: user, isLoading } = useMe();
  return (
    <div>
      <PageHeader title="Settings" subtitle="Your profile and how Doseday counts your day." />
      {isLoading || !user ? <Spinner /> : <SettingsForm user={user} />}
      <p className="mt-6 max-w-xl text-xs text-slate-500">
        Doseday is a personal tracker and does not give medical advice. Always follow the
        instructions from your prescriber or pharmacist.
      </p>
    </div>
  );
}
