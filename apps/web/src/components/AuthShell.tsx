import type { ReactNode } from 'react';
import { CheckIcon } from './icons';
import { Logo } from './Logo';

const POINTS = [
  'Daily, weekly, every-few-days and as-needed schedules',
  'One tap to take, skip or undo, with your stock kept count',
  'Adherence, streaks and refill-by dates you can plan around',
];

export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="hidden flex-col justify-between bg-brand-800 p-12 text-white lg:flex">
        <Logo className="text-xl" />
        <div>
          <h2 className="max-w-md text-4xl leading-tight font-bold">
            Every dose on time, and never run out.
          </h2>
          <ul className="mt-8 space-y-3 text-brand-100">
            {POINTS.map((p) => (
              <li key={p} className="flex gap-3">
                <CheckIcon className="mt-0.5 shrink-0 text-brand-200" /> {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-brand-200">
          Doseday is a personal tracker, not medical advice. Follow your prescriber’s instructions.
        </p>
      </aside>
      <main className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <Logo className="mb-8 text-xl lg:hidden" />
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          <div className="mt-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
