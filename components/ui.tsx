"use client";

import { freshnessLabel, freshnessLevel } from "@/lib/dates";

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={`${className} animate-spin`} viewBox="0 0 24 24" fill="none" aria-label="Loading">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" className="opacity-20" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function ErrorBox({
  message,
  onRetry,
  retrying,
}: {
  message: string;
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <div className="rounded-xl border-2 border-danger/40 bg-red-50 p-3">
      <p className="text-sm font-bold text-danger">Something went wrong</p>
      <p className="mt-0.5 text-sm text-ink/70">{message}</p>
      <button type="button" onClick={onRetry} disabled={retrying} className="btn-outline mt-2 !min-h-10 text-sm">
        {retrying ? <Spinner /> : null}
        {retrying ? "Retrying…" : "Retry"}
      </button>
    </div>
  );
}

const LEVEL_STYLES: Record<string, string> = {
  expired: "bg-danger text-white",
  urgent: "bg-risk text-white",
  soon: "bg-caution text-white",
  fresh: "bg-fresh text-white",
};

export function FreshnessBadge({ daysLeft }: { daysLeft: number }) {
  const level = freshnessLevel(daysLeft);
  return (
    <span
      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-black tabular-nums ${LEVEL_STYLES[level]}`}
    >
      {freshnessLabel(daysLeft)}
    </span>
  );
}

export function SectionHeading({ children }: { children: React.ReactNode }) {
  return <h2 className="label-heading mb-2">{children}</h2>;
}
