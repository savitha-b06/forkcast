"use client";

import { useState } from "react";
import { postJSON } from "@/lib/api";
import { daysUntil } from "@/lib/dates";
import { useStore } from "@/lib/store";
import { ErrorBox, SectionHeading, Spinner } from "./ui";

export default function WeeklyDigest() {
  const items = useStore((s) => s.items);
  const events = useStore((s) => s.events);
  const [memo, setMemo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    setLoading(true);
    setError(null);
    try {
      const cutoff = new Date(Date.now() - 28 * 86_400_000).toISOString();
      const res = await postJSON<{ memo: string }>("/api/digest", {
        pantry: items
          .filter((i) => i.status === "active")
          .map((i) => ({ name: i.name, daysToExpiry: daysUntil(i.expiry), quantity: i.quantity })),
        recentEvents: events.filter((e) => e.timestamp >= cutoff),
      });
      setMemo(res.memo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Digest failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section>
      <SectionHeading>Weekly digest</SectionHeading>
      <div className="card p-4">
        {memo ? (
          <>
            <p className="whitespace-pre-line text-sm leading-relaxed">{memo}</p>
            <button type="button" onClick={() => void generate()} disabled={loading} className="btn-ghost mt-3 !min-h-10 text-xs">
              {loading ? <Spinner /> : null} Regenerate
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-ink/60">
              A short memo on what to eat first this week and what you keep over-buying.
            </p>
            <button type="button" onClick={() => void generate()} disabled={loading} className="btn-outline mt-3 w-full">
              {loading ? <Spinner /> : null}
              {loading ? "Writing your digest…" : "Write this week’s digest"}
            </button>
          </>
        )}
        {error ? (
          <div className="mt-3">
            <ErrorBox message={error} onRetry={() => void generate()} retrying={loading} />
          </div>
        ) : null}
      </div>
    </section>
  );
}
