export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold tracking-tight ${className}`}>
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="#0f766e" />
        <g transform="rotate(-40 16 16)">
          <rect x="6" y="11.5" width="20" height="9" rx="4.5" fill="#fff" />
          <path d="M16 11.5h5.5a4.5 4.5 0 0 1 0 9H16z" fill="#5eead4" />
        </g>
      </svg>
      <span>Doseday</span>
    </span>
  );
}
