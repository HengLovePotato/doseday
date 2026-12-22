import { type FormEvent, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError } from '../api/client';
import { useAuth } from '../api/hooks';
import { AuthShell } from '../components/AuthShell';
import { ErrorNotice, Field } from '../components/ui';
import { browserTimezone, timezones } from '../lib/format';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const zones = useMemo(() => timezones(), []);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [timezone, setTimezone] = useState(() => {
    const tz = browserTimezone();
    return zones.includes(tz) ? tz : 'UTC';
  });
  const [localError, setLocalError] = useState<string | null>(null);
  const fieldErrors = register.error instanceof ApiError ? register.error.fieldErrors : {};

  function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      setLocalError('Use at least 8 characters for the password.');
      return;
    }
    setLocalError(null);
    register.mutate(
      { displayName, email, password, timezone },
      { onSuccess: () => navigate('/medications/new', { replace: true }) },
    );
  }

  return (
    <AuthShell title="Create your account">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Your name" htmlFor="name" error={fieldErrors.displayName}>
          <input
            id="name"
            autoComplete="name"
            required
            maxLength={60}
            className="input"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </Field>
        <Field label="Email" htmlFor="email" error={fieldErrors.email}>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field
          label="Password"
          htmlFor="password"
          error={localError ?? fieldErrors.password}
          hint="At least 8 characters."
        >
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            className="input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <Field label="Time zone" htmlFor="timezone" hint="Decides when your day starts and ends.">
          <select
            id="timezone"
            className="input"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
          >
            {zones.map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
        </Field>
        {!(register.error instanceof ApiError && Object.keys(fieldErrors).length) && (
          <ErrorNotice error={register.error} />
        )}
        <button type="submit" className="btn-primary w-full" disabled={register.isPending}>
          {register.isPending ? 'Creating…' : 'Create account'}
        </button>
      </form>
      <p className="mt-6 text-sm text-slate-600">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-brand-700 hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
