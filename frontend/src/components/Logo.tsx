import { cn } from "@/lib/utils";

/** An open ring with a lime dot sitting in its gap: the approval gate the agent pauses at. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-8 w-8", className)} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#141414" />
      <circle cx="16" cy="16" r="7" fill="none" stroke="#fbfaf7" strokeWidth="2.4" strokeLinecap="round"
        strokeDasharray="36 8" />
      <circle cx="21.9" cy="12.2" r="2" fill="#d7f56a" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="font-serif text-xl font-medium tracking-tight">Agentic Ops Copilot</span>
    </span>
  );
}
