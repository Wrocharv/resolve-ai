/** Marca Resolve Aí: o acento de "Aí" vira o sinal de resolvido. */
export function LogoMarca({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#1d4ed8" />
      <path
        d="M18 34l9 9 19-21"
        fill="none"
        stroke="#a3e635"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMarca />
      <span className="text-xl font-extrabold tracking-tight">
        Resolve <span className="text-primary">Aí</span>
      </span>
    </span>
  );
}
